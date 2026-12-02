import { translatePlanet, translateSign, translateNakshatra } from '../i18n/astrologyTerms';
import BookChart from './BookChart';
import { DataTable, Unavailable } from './BookPage';
import { buildExtraChapters } from './chaptersExtra';
import {
  GRAHAS, SIGNS, SIGN_LORDS, VARGA_KEYS, chunk, signNumber, formatDegree, formatUtcOffset, formatTime,
  nameKey, canonicalNakshatra, ordinalEn,
} from './bookUtils';

const AREAS = ['marriage', 'career', 'finance', 'education', 'family', 'health'];

/**
 * Builds the chapters of the Kundali book. Each chapter is
 *   { id, source, available, pages: [ReactNode, ...] }
 * Every page's content is sized (by chunking) to fit one A4 sheet, so the
 * page count - and therefore the table of contents - is known up front.
 */
export function buildChapters({ kundali, book, t, lang, match }) {
  const T = (key, opts) => t(`kbook.${key}`, opts);
  const pl = (n) => translatePlanet(n, lang);
  const sg = (n) => translateSign(n, lang);
  const nk = (n) => translateNakshatra(canonicalNakshatra(n), lang);
  // English reads "the 11th house"; Hindi/Marathi templates use the bare number.
  const H = (n) => (lang === 'en' ? ordinalEn(n) : n);
  const list = (arr) => (arr || []).map(pl).join(', ');
  const locale = lang === 'hi' ? 'hi-IN' : lang === 'mr' ? 'mr-IN' : 'en-IN';
  const fmtDate = (s) => {
    if (!s) return '';
    const d = new Date(`${String(s).slice(0, 10)}T00:00:00`);
    return Number.isNaN(d.getTime()) ? String(s) : d.toLocaleDateString(locale, { day: '2-digit', month: 'short', year: 'numeric' });
  };
  const dig = (d) => (d ? T(`dignity.${d}`) : '');
  const tone = (x) => T(`tone.${x || 'neutral'}`);

  const planets = (kundali.planets || []).filter((p) => GRAHAS.includes(p.planet));
  const charts = book?.provider?.charts;
  const calc = book?.calculated || {};
  const strengths = calc.strengths || [];
  const strengthOf = (planet) => strengths.find((s) => s.planet === planet);
  const houses = calc.houses || [];
  const ascSign = signNumber(kundali.lagna);
  const planetsAsChart = planets.map((p) => ({ planet: p.planet, sign: signNumber(p.sign), retrograde: Boolean(p.retrograde) }));
  const lagnaLord = SIGN_LORDS[ascSign - 1];
  const asc = book?.provider?.ascendant;
  // New yogas/doshas have names under yogaNames2/doshaNames2 (the first release's under yogaNames/doshaNames).
  const nameOf = (group, rawKey, fallback) => {
    const key = nameKey(rawKey);
    return t(`kbook.${group}.${key}`, { defaultValue: t(`kbook.${group}2.${key}`, { defaultValue: fallback || rawKey }) });
  };
  const textOf = (group, rawKey, fallback) => {
    const key = nameKey(rawKey);
    return t(`kbook.${group}.${key}`, { defaultValue: t(`kbook.${group}2.${key}`, { defaultValue: fallback || '' }) });
  };
  const yogaName = (k, f) => nameOf('yogaNames', k, f);
  const doshaName = (k, f) => nameOf('doshaNames', k, f);

  const chapters = [];
  const add = (id, source, pages, available = true) => chapters.push({ id, source, available, pages });
  const Block = ({ title, children }) => (
    <div className="bk-block">
      {title ? <h3 className="bk-h3">{title}</h3> : null}
      {children}
    </div>
  );

  // 1. Birth information
  const moonNak = planets.find((p) => p.planet === 'Moon');
  add('birth', null, [
    <>
      <p className="bk-p">{T('birth.intro')}</p>
      <DataTable
        className="bk-kv"
        rows={[
          [T('common.name'), kundali.full_name],
          [T('common.gender'), kundali.gender ? T(`gender.${kundali.gender}`) : T('common.dash')],
          [T('common.dob'), fmtDate(kundali.date_of_birth)],
          [T('common.tob'), formatTime(kundali.time_of_birth)],
          [T('common.pob'), kundali.place_of_birth],
          [T('common.latitude'), Number(kundali.latitude).toFixed(4)],
          [T('common.longitude'), Number(kundali.longitude).toFixed(4)],
          [T('common.timezone'), `${kundali.timezone || ''} (UTC${formatUtcOffset(kundali.utc_offset_minutes)})`],
          [T('common.ayanamsha'), kundali.ayanamsa || 'Lahiri'],
          [T('common.observation'), 'Topocentric'],
          [T('birth.balance'), moonNak ? `${nk(moonNak.nakshatra)} (${T('common.pada')} ${moonNak.nakshatra_pada})` : T('common.dash')],
        ]}
      />
    </>,
  ]);

  // 2. Lagna and Rashi
  const lagnaH = houses[0];
  const rashiLord = SIGN_LORDS[signNumber(kundali.rashi) - 1];
  const ascData = asc?.status === 'available' ? asc.data : null;
  add('lagna', 'mixed', [
    <>
      <Block title={T('lagna.lagnaTitle')}>
        <p className="bk-big">{sg(kundali.lagna)}</p>
        <p className="bk-p">
          {T('lagna.lagnaText', {
            sign: sg(kundali.lagna), lord: pl(lagnaLord),
            house: lagnaH?.lordHouse ? H(lagnaH.lordHouse) : '—', lordSign: lagnaH?.lordSign ? sg(lagnaH.lordSign) : '—',
          })}
        </p>
        {ascData ? (
          <DataTable
            className="bk-kv"
            compact
            rows={[
              [T('lagna2.degree'), formatDegree(ascData.degree)],
              [T('lagna2.nakshatra'), `${nk(ascData.nakshatra)} · ${T('common.pada')} ${ascData.pada}`],
              [T('lagna2.nakshatraLord'), ascData.nakshatraLord ? pl(ascData.nakshatraLord) : T('common.dash')],
            ]}
          />
        ) : <p className="bk-muted">{T('lagna2.unavailable')}</p>}
        <p className="bk-p"><strong>{T('lagna2.personality')}:</strong> {T(`lagnaDesc.${kundali.lagna}`, { defaultValue: '' })}</p>
      </Block>
      <Block title={T('lagna.rashiTitle')}>
        <p className="bk-big">{sg(kundali.rashi)}</p>
        <p className="bk-p">{T('lagna.rashiText', { sign: sg(kundali.rashi), lord: pl(rashiLord) })}</p>
        <p className="bk-p"><strong>{T('lagna2.moonPersonality')}:</strong> {T(`rashiDesc.${kundali.rashi}`, { defaultValue: '' })}</p>
      </Block>
      <Block title={T('lagna.nakTitle')}>
        <p className="bk-big">{nk(kundali.nakshatra)} · {T('common.pada')} {kundali.nakshatra_pada}</p>
        <p className="bk-p">{T('lagna.nakText', { nakshatra: nk(kundali.nakshatra), pada: kundali.nakshatra_pada })}</p>
      </Block>
    </>,
  ]);

  // 3. Planetary positions
  const combustSet = new Set((calc.combustion || []).filter((x) => x.combust).map((x) => x.planet));
  const vargSet = new Set(calc.vargottama || []);
  add('planets', 'mixed', [
    <>
      <p className="bk-p">{T('planets.intro')}</p>
      <DataTable
        head={[T('common.planet'), T('common.sign'), T('common.degree'), T('common.house'), T('common.nakshatra'), T('common.pada'), T('common.retro'), T('common.dignity'), T('functional.combust'), T('functional.vargottamaCol')]}
        rows={planets.map((p) => [
          pl(p.planet), sg(p.sign), formatDegree(p.degree), p.house, nk(p.nakshatra), p.nakshatra_pada,
          p.retrograde ? T('common.retroShort') : '',
          dig(strengthOf(p.planet)?.dignity) || T('common.dash'),
          combustSet.has(p.planet) ? '✓' : '', vargSet.has(p.planet) ? '✓' : '',
        ])}
        compact
      />
    </>,
  ]);

  // 4. Planet-wise analysis (3 per page)
  add('planetwise', 'mixed', chunk(planets, 3).map((group, gi) => (
    <>
      {gi === 0 ? <p className="bk-p">{T('planetwise.intro')}</p> : null}
      {group.map((p) => {
        const s = strengthOf(p.planet);
        return (
          <Block key={p.planet} title={pl(p.planet)}>
            <p className="bk-p">
              {T('planetwise.placed', { planet: pl(p.planet), sign: sg(p.sign), house: H(p.house), dignity: dig(s?.dignity) || T('dignity.neutral'), nakshatra: nk(p.nakshatra), pada: p.nakshatra_pada })}
            </p>
            <p className="bk-p"><strong>{T('planetwise.signifies')}:</strong> {T(`planetThemes.${p.planet}`)}.</p>
            <p className="bk-p">
              {s && s.shadbalaPercent != null
                ? T('planetwise.strength', { percent: Math.round(s.shadbalaPercent), rupas: s.rupas })
                : T('planetwise.strengthNA')}
            </p>
            {p.retrograde ? <p className="bk-p">{T('planetwise.retrograde')}</p> : null}
            {s?.tone ? <p className="bk-p"><strong>{T('planetwise.tone')}:</strong> {tone(s.tone)}</p> : null}
          </Block>
        );
      })}
    </>
  )));

  // 5. D1 chart
  add('d1', 'provider', [
    <>
      <p className="bk-p">{T('d1.intro')}</p>
      <div className="bk-chart-pair">
        <figure><BookChart ascSign={ascSign} planets={planetsAsChart} variant="north" label={T('d1.north')} /><figcaption>{T('d1.north')}</figcaption></figure>
        <figure><BookChart ascSign={ascSign} planets={planetsAsChart} variant="south" label={T('d1.south')} /><figcaption>{T('d1.south')}</figcaption></figure>
      </div>
      <p className="bk-muted">{T('d1.legend')}</p>
      <p className="bk-p"><strong>{T('lagna.lagnaTitle')}:</strong> {sg(kundali.lagna)} · <strong>{T('lagna.rashiTitle')}:</strong> {sg(kundali.rashi)}</p>
    </>,
  ]);

  // 6. Bhava chalit (not offered) + whole-sign house table
  add('bhava', 'calculated', [
    <>
      <p className="bk-p">{T('bhava.intro')}</p>
      <Unavailable message={T('unavailable.bhava')} />
      <h3 className="bk-h3">{T('bhava.tableTitle')}</h3>
      <DataTable
        head={[T('common.house'), T('common.sign'), T('common.lord'), T('common.occupants')]}
        rows={houses.map((h) => [`${h.house} · ${T(`houseName.${h.house}`)}`, sg(h.sign), pl(h.lord), h.occupants.length ? list(h.occupants) : T('common.dash')])}
      />
    </>,
  ]);

  // 7. Divisional charts (2 per page)
  const chartData = charts?.data || {};
  const vargaCards = VARGA_KEYS.map((key) => {
    const c = chartData[key];
    return (
      <div className="bk-varga" key={key}>
        <h3 className="bk-h3">{key} · {T(`varga.${key}.name`)} <span className="bk-muted">— {T(`varga.${key}.purpose`)}</span></h3>
        {c ? (
          <>
            <div className="bk-chart-pair bk-chart-pair-sm">
              <figure><BookChart ascSign={c.ascendantSign} planets={c.planets} variant="north" label={`${key} ${T('d1.north')}`} /><figcaption>{T('d1.north')}</figcaption></figure>
              <figure><BookChart ascSign={c.ascendantSign} planets={c.planets} variant="south" label={`${key} ${T('d1.south')}`} /><figcaption>{T('d1.south')}</figcaption></figure>
            </div>
            <p className="bk-muted">{T('vargas.asc', { sign: sg(SIGNS[c.ascendantSign - 1]) })}</p>
          </>
        ) : (
          <Unavailable message={T('unavailable.chart')} reason={charts?.missing?.[key] || charts?.reason} />
        )}
      </div>
    );
  });
  add('vargas', 'provider', chunk(vargaCards, 2).map((pair, i) => (
    <>
      {i === 0 ? <p className="bk-p">{T('vargas.intro')}</p> : null}
      {pair}
    </>
  )), charts?.status !== 'unavailable');

  // 8. Twelve houses (3 per page)
  add('houses', 'software', chunk(houses, 3).map((group, gi) => (
    <>
      {gi === 0 ? <p className="bk-p">{T('houses.intro')}</p> : null}
      {group.map((h) => (
        <Block key={h.house} title={`${h.house} · ${T(`houseName.${h.house}`)}`}>
          <p className="bk-p">{T('houses.signText', { house: H(h.house), sign: sg(h.sign), lord: pl(h.lord) })} {h.lordHouse ? T('houses.lordText', { lord: pl(h.lord), lordHouse: H(h.lordHouse), lordSign: sg(h.lordSign), dignity: dig(h.lordDignity) }) : ''}</p>
          <p className="bk-p">{h.occupants.length ? T('houses.occupantsText', { planets: list(h.occupants) }) : T('houses.noOccupants')} {h.aspectedBy.length ? T('houses.aspectedText', { planets: list(h.aspectedBy) }) : T('houses.noAspects')}</p>
          <p className="bk-muted"><strong>{T('houses.signifies')}:</strong> {T(`houseThemes.${h.house}`)}.</p>
        </Block>
      ))}
    </>
  )));

  // 9. Aspects and conjunctions
  const aspects = calc.aspects || [];
  const aspectRows = GRAHAS.map((g) => {
    const mine = aspects.filter((a) => a.planet === g);
    if (!mine.length) return null;
    const hit = [...new Set(mine.flatMap((a) => a.planetsAspected))];
    return [pl(g), mine[0].fromHouse, mine.map((a) => a.targetHouse).join(', '), hit.length ? list(hit) : T('common.dash')];
  }).filter(Boolean);
  const conj = calc.conjunctions || [];
  add('aspects', 'calculated', [
    <>
      <p className="bk-p">{T('aspects.intro')}</p>
      <h3 className="bk-h3">{T('aspects.aspectsTable')}</h3>
      <DataTable head={[T('common.planet'), T('common.house'), T('common.aspectsHouses'), T('common.planetsAspected')]} rows={aspectRows} />
      <h3 className="bk-h3">{T('aspects.conjunctionsTitle')}</h3>
      {conj.length ? (
        <ul className="bk-list">
          {conj.map((c) => <li key={c.house}>{T('aspects.conjunctionText', { house: H(c.house), sign: sg(c.sign), planets: list(c.planets) })}</li>)}
        </ul>
      ) : <p className="bk-p">{T('aspects.noConjunctions')}</p>}
    </>,
  ]);

  // 10. Yogas
  const yogaItems = [
    ...(kundali.yogas || []).map((y) => ({ key: nameKey(y.yoga_name), name: y.yoga_name, fallback: y.description, planets: null, detail: null })),
    ...(calc.extraYogas || []).map((y) => ({ key: nameKey(y.key), name: y.name, fallback: null, planets: y.planets, detail: y.detail || null })),
  ];
  const detailOf = (item) => {
    if (!item.detail) return null;
    if (item.key === 'parivartanayoga') return T(`parivartanaKinds.${item.detail}`);
    if (item.key === 'amalayoga') return T(`amalaFrom.${item.detail}`);
    if (item.key === 'gandmooldosha') return nk(item.detail);
    if (item.key === 'kaalsarptype') return `${T(`kaalSarpTypes.${item.detail}`, { defaultValue: item.detail })} ${T('doshaNames2.kaalsarptype')}`;
    return null;
  };
  const yogaCard = (y) => (
    <Block key={y.key + (y.planets ? y.planets.join('') : '')} title={yogaName(y.key, y.name)}>
      <p className="bk-p">{textOf('yogaText', y.key, y.fallback)}</p>
      {y.planets ? <p className="bk-muted">{T('yogas.formedBy', { planets: list(y.planets) })}{detailOf(y) ? ` · ${detailOf(y)}` : ''}</p> : null}
    </Block>
  );
  add('yogas', 'software', yogaItems.length
    ? chunk(yogaItems, 5).map((group, i) => (<>{i === 0 ? <p className="bk-p">{T('yogas.intro')}</p> : null}{group.map(yogaCard)}</>))
    : [<><p className="bk-p">{T('yogas.intro')}</p><p className="bk-p">{T('yogas.none')}</p></>]);

  // 11. Doshas
  const doshaItems = [
    ...(kundali.doshas || []).map((d) => ({ key: nameKey(d.dosha_name), name: d.dosha_name, present: Boolean(d.present), fallback: d.description, detail: null })),
    ...(calc.extraDoshas || []).map((d) => ({ key: nameKey(d.key), name: d.name, present: true, fallback: null, detail: d.detail || null })),
  ];
  const doshaPresent = doshaItems.filter((d) => d.present);
  const doshaCard = (d) => (
    <Block key={d.key} title={doshaName(d.key, d.name)}>
      <p className="bk-p">{textOf('doshaText', d.key, d.fallback)}</p>
      {detailOf(d) ? <p className="bk-muted">{detailOf(d)}</p> : null}
    </Block>
  );
  add('doshas', 'software', [
    <>
      <p className="bk-p">{T('doshas.intro')}</p>
      <h3 className="bk-h3">{T('doshas.checked')}</h3>
      <DataTable
        rows={doshaItems.map((d) => [doshaName(d.key, d.name), d.present ? T('common.present') : T('common.absent')])}
        compact
      />
      {doshaPresent.length === 0 ? <p className="bk-p">{T('doshas.none')}</p> : null}
      {doshaPresent.slice(0, 2).map(doshaCard)}
    </>,
    ...chunk(doshaPresent.slice(2), 6).map((g) => <>{g.map(doshaCard)}</>),
  ]);

  // 12. Shadbala
  const sb = book?.provider?.shadbala;
  if (sb?.status === 'available') {
    const summary = sb.data.summary;
    const brk = sb.data.breakup;
    const order = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];
    const ranked = [...order].sort((a, b) => summary[b].percentage_strength - summary[a].percentage_strength);
    const r1 = (n) => Number(n).toFixed(1);
    add('shadbala', 'provider', [
      <>
        <p className="bk-p">{T('shadbala.intro')}</p>
        <h3 className="bk-h3">{T('shadbala.summary')}</h3>
        <DataTable
          head={[T('common.planet'), T('shadbala.total'), T('shadbala.rupas'), T('shadbala.percent'), T('shadbala.ishta'), T('shadbala.kashta'), '']}
          rows={order.map((p) => [pl(p), r1(summary[p].Shadbala), summary[p].rupas, `${r1(summary[p].percentage_strength)}%`, r1(summary[p].ishta_phala), r1(summary[p].kashta_phala),
            summary[p].percentage_strength >= 100 ? T('shadbala.strong') : T('shadbala.weak')])}
        />
        <div className="bk-bars">
          {order.map((p) => (
            <div className="bk-bar-row" key={p}>
              <span>{pl(p)}</span>
              <div className="bk-bar"><div className={`bk-bar-fill ${summary[p].percentage_strength >= 100 ? 'bk-bar-ok' : 'bk-bar-low'}`} style={{ width: `${Math.min(100, summary[p].percentage_strength / 1.6)}%` }} /></div>
              <span>{Math.round(summary[p].percentage_strength)}%</span>
            </div>
          ))}
        </div>
        <h3 className="bk-h3">{T('shadbala.breakup')}</h3>
        <DataTable
          head={[T('common.planet'), T('shadbala.sthana'), T('shadbala.kaala'), T('shadbala.dig'), T('shadbala.chesta'), T('shadbala.drik'), T('shadbala.naisargika')]}
          rows={order.map((p) => [pl(p), r1(brk[p].sthana), r1(brk[p].kaala), r1(brk[p].dig_balam), r1(brk[p].chesta), r1(brk[p].drik_balam), r1(brk[p].naisargika)])}
          compact
        />
        <p className="bk-p">{T('shadbala.strongest', { planet: pl(ranked[0]), percent: Math.round(summary[ranked[0]].percentage_strength) })} {T('shadbala.weakest', { planet: pl(ranked[6]), percent: Math.round(summary[ranked[6]].percentage_strength) })}</p>
      </>,
    ]);
  } else {
    add('shadbala', 'provider', [<><p className="bk-p">{T('shadbala.intro')}</p><Unavailable reason={sb?.reason} /></>], false);
  }

  // 13. Vimshottari Dasha
  const tree = calc.dasha?.tree || [];
  const current = calc.dasha?.current;
  const balance = calc.dasha?.balance;
  const analysis = calc.dasha?.analysis || [];
  const fmtShort = (d) => (d ? new Date(`${String(d).slice(0, 10)}T00:00:00`).toLocaleDateString(locale, { day: '2-digit', month: 'short', year: '2-digit' }) : '');
  if (tree.length) {
    const spanDays = (n) => (Date.parse(n.endDate) - Date.parse(n.startDate)) / 86400000;
    const total = tree.reduce((sum, n) => sum + spanDays(n), 0);
    const dashaPages = [];
    dashaPages.push(
      <>
        <p className="bk-p">{T('dasha.intro')}</p>
        {current ? (
          <div className="bk-callout">
            <strong>{T('dasha.current', { date: fmtDate(book.meta.asOf) })}</strong>
            <p>{T('dasha.currentText', { maha: pl(current.maha.planet), antar: current.antar ? pl(current.antar.planet) : '—', pratyantar: current.pratyantar ? pl(current.pratyantar.planet) : '—' })}</p>
            {current.pratyantar ? <p className="bk-muted">{fmtDate(current.pratyantar.startDate)} – {fmtDate(current.pratyantar.endDate)}</p> : null}
          </div>
        ) : null}
        {balance ? <p className="bk-p">{T('dashaPhala.balance', { planet: pl(balance.planet), years: balance.years, months: balance.months, days: balance.days })}</p> : null}
        <h3 className="bk-h3">{T('dasha.timeline')}</h3>
        <div className="bk-timeline">
          {tree.map((m) => (
            <div key={m.planet + m.startDate} className={`bk-seg ${current?.maha.planet === m.planet && current.maha.startDate === m.startDate ? 'bk-seg-now' : ''}`} style={{ flexGrow: spanDays(m) / total }}>
              <span>{t(`kbook.abbr.${m.planet}`)}</span>
              <small>{String(m.startDate).slice(0, 4)}</small>
            </div>
          ))}
        </div>
        <h3 className="bk-h3">{T('dasha.mahaTable')}</h3>
        <DataTable head={[T('dasha.maha'), T('common.start'), T('common.end')]} rows={tree.map((m) => [pl(m.planet), fmtDate(m.startDate), fmtDate(m.endDate)])} />
      </>
    );
    const relOf = (a) => (a ? T(`dashaPhala.relations.${a.relation}`) : T('common.dash'));
    chunk(tree, 3).forEach((group, gi) => dashaPages.push(
      <>
        {gi === 0 ? <p className="bk-muted">{T('dashaPhala.antarNote')}</p> : null}
        {group.map((m) => {
          const an = analysis.find((x) => x.planet === m.planet && x.startDate === m.startDate);
          return (
            <Block key={m.planet + m.startDate} title={T('dasha.antarTitle', { maha: pl(m.planet) })}>
              <DataTable
                head={[T('dasha.antar'), T('common.start'), T('common.end'), T('dashaPhala.relation'), T('dashaPhala.fromMaha')]}
                rows={(m.children || []).map((a, i) => {
                  const x = an?.antars?.[i];
                  return [pl(a.planet), fmtDate(a.startDate), fmtDate(a.endDate), relOf(x), x?.fromMaha ? H(x.fromMaha) : T('common.dash')];
                })}
                compact
              />
            </Block>
          );
        })}
      </>
    ));
    const prat = tree.flatMap((m) => (m.children || []).filter((a) => a.children && a.children.length).map((a) => ({ maha: m.planet, antar: a })));
    chunk(prat, 12).forEach((group, i) => dashaPages.push(
      <>
        {i === 0 ? <p className="bk-muted">{T('dasha.pratyantarNote')}</p> : null}
        <div className="bk-three-col">
          {group.map((g) => (
            <div key={g.maha + g.antar.startDate} className="bk-mini">
              <h4 className="bk-h4">{pl(g.maha)} – {pl(g.antar.planet)}</h4>
              <p className="bk-tiny">{fmtShort(g.antar.startDate)} – {fmtShort(g.antar.endDate)}</p>
              <DataTable head={[T('dasha.pratyantar'), T('common.start')]} rows={g.antar.children.map((c2) => [pl(c2.planet), fmtShort(c2.startDate)])} compact className="bk-pt" />
            </div>
          ))}
        </div>
      </>
    ));
    add('dasha', 'mixed', dashaPages);
  } else {
    add('dasha', 'mixed', [<><p className="bk-p">{T('dasha.intro')}</p><Unavailable /></>], false);
  }

  // 14. Ashtakavarga
  const av = kundali.ashtakavarga || [];
  if (av.length) {
    const avPlanets = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];
    const pts = (planet, h) => av.find((r) => r.planet === planet && r.house === h)?.points ?? '';
    const sarva = Array.from({ length: 12 }, (_, i) => pts('SARVA', i + 1));
    add('ashtakavarga', 'calculated', [
      <>
        <p className="bk-p">{T('ashtakavarga.intro')}</p>
        <h3 className="bk-h3">{T('ashtakavarga.bhinna')}</h3>
        <DataTable
          head={[T('common.planet'), ...Array.from({ length: 12 }, (_, i) => i + 1), T('ashtakavarga.total')]}
          rows={avPlanets.map((p) => {
            const row = Array.from({ length: 12 }, (_, i) => pts(p, i + 1));
            return [pl(p), ...row, row.reduce((s, v) => s + (Number(v) || 0), 0)];
          })}
          compact
          className="bk-av"
        />
        <h3 className="bk-h3">{T('ashtakavarga.sarva')}</h3>
        <DataTable head={Array.from({ length: 12 }, (_, i) => `${T('common.house')} ${i + 1}`)} rows={[sarva]} compact className="bk-av" />
      </>,
    ]);
  } else {
    add('ashtakavarga', 'calculated', [<><p className="bk-p">{T('ashtakavarga.intro')}</p><Unavailable message={T('ashtakavarga.none')} /></>], false);
  }

  // 15. Panchang
  const pc = book?.provider?.panchang;
  if (pc && pc.status !== 'unavailable' && pc.data?.base) {
    const d = pc.data;
    const b = d.base;
    const hit = (obj) => (obj ? `${obj.lord || obj.name} (${String(obj.starts_at).slice(11, 16)}–${String(obj.ends_at).slice(11, 16)})` : T('panchang.notFound'));
    const horaTxt = d.horaAtBirth ? `${pl(d.horaAtBirth.lord)} (${String(d.horaAtBirth.starts_at).slice(11, 16)}–${String(d.horaAtBirth.ends_at).slice(11, 16)})` : T('panchang.notFound');
    const rows = [
      [T('panchang.tithi'), b.tithi ? `${b.tithi.name} (${b.tithi.number})` : '—'],
      [T('panchang.paksha'), b.tithi ? T(`panchang.${b.tithi.paksha}`, { defaultValue: b.tithi.paksha }) : '—'],
      [T('panchang.nakshatra'), b.nakshatra ? nk(b.nakshatra.name) : '—'],
      [T('panchang.yoga'), b.yoga?.['1'] ? b.yoga['1'].name : '—'],
      [T('panchang.karana'), b.karana?.['1'] ? b.karana['1'].name : '—'],
      [T('panchang.vara'), b.weekday ? b.weekday.vedic_weekday_name || b.weekday.weekday_name : '—'],
      [T('panchang.sunrise'), b.sunrise || '—'],
      [T('panchang.sunset'), b.sunset || '—'],
      [T('panchang.lunarMonth'), d.lunarMonth?.lunar_month_name || '—'],
      [T('panchang.ritu'), d.ritu?.name || '—'],
      [T('panchang.samvat'), d.samvat ? `${d.samvat.vikram_chaitradi_number} (${d.samvat.vikram_chaitradi_year_name})` : '—'],
      [T('panchang.saka'), d.samvat ? `${d.samvat.saka_salivahana_number} (${d.samvat.saka_salivahana_year_name})` : '—'],
      [T('panchang.ayana'), d.aayanam || '—'],
      [T('panchang.hora'), horaTxt],
      [T('panchang.choghadiya'), hit(d.choghadiyaAtBirth)],
    ];
    const tod = d.timesOfDay;
    const birthStamp = `${String(kundali.date_of_birth).slice(0, 10)} ${formatTime(kundali.time_of_birth)}:00`;
    const hm = (stamp) => {
      const text = String(stamp);
      return text.slice(0, 10) === birthStamp.slice(0, 10) ? text.slice(11, 16) : `${text.slice(8, 10)}/${text.slice(5, 7)} ${text.slice(11, 16)}`;
    };
    const periodKeys = ['abhijit', 'amrit_kaal', 'brahma_muhurat', 'rahu_kalam', 'yama_gandam', 'gulika_kalam', 'dur_muhurat', 'varjyam'];
    const goodKeys = ['abhijit', 'amrit_kaal', 'brahma_muhurat'];
    const timeRows = [];
    const inside = [];
    for (const key of periodKeys) {
      const v = tod && tod[key];
      if (!v) continue;
      const items = v.starts_at ? [v] : Object.values(v);
      items.forEach((it, idx) => {
        const label = `${T(`panchang2.${key}`)}${items.length > 1 ? ` ${idx + 1}` : ''}`;
        timeRows.push([label, hm(it.starts_at), hm(it.ends_at), goodKeys.includes(key) ? T('panchang2.good') : T('panchang2.bad')]);
        if (it.starts_at <= birthStamp && birthStamp < it.ends_at) inside.push(label);
      });
    }
    const panchangPages = [
      <>
        <p className="bk-p">{T('panchang.intro')}</p>
        <DataTable className="bk-kv" rows={rows} />
        {!tod ? <p className="bk-muted">{T('panchang2.unavailable')}</p> : null}
      </>,
    ];
    if (tod) {
      panchangPages.push(
        <>
          <h3 className="bk-h3">{T('panchang2.timesTitle')}</h3>
          <DataTable head={[T('panchang2.name'), T('panchang2.from'), T('panchang2.to'), T('panchang2.kind')]} rows={timeRows} />
          <p className="bk-callout">{inside.length ? T('panchang2.birthIn', { names: inside.join(', ') }) : T('panchang2.birthNone')}</p>
        </>
      );
    }
    add('panchang', 'provider', panchangPages);
  } else {
    add('panchang', 'provider', [<><p className="bk-p">{T('panchang.intro')}</p><Unavailable reason={pc?.reason} /></>], false);
  }

  // 16. Ashtakoot Gun Milan
  const ka = calc.kootaAttributes;
  const kootas = [['varna', 1], ['vashya', 2], ['tara', 3], ['yoni', 4], ['graha', 5], ['gana', 6], ['bhakoot', 7], ['nadi', 8]];
  const descKey = { varna: 'varnaDesc', vashya: 'vashyaDesc', tara: 'taraDesc', yoni: 'yoniDesc', graha: 'grahaDesc', gana: 'ganaDesc', bhakoot: 'bhakootDesc', nadi: 'nadiDesc' };
  const kootaKey = { Varna: 'varna', Vashya: 'vashya', Tara: 'tara', Yoni: 'yoni', 'Graha Maitri': 'graha', Gana: 'gana', Bhakoot: 'bhakoot', Nadi: 'nadi' };
  let gunPartnerPage = null;
  if (match) {
    const pv = match.provider;
    const names = Object.keys(kootaKey);
    const localOf = (n) => match.local.kootas.find((k) => k.name === n);
    const scoreOf = (n) => (pv ? pv.kootas[n]?.score : localOf(n)?.score);
    const total = pv ? pv.totalScore : match.local.totalScore;
    const verdictKey = total >= 28 ? 'excellent' : total >= 21 ? 'good' : total >= 18 ? 'average' : 'low';
    const nadiZero = scoreOf('Nadi') === 0;
    const bhakootZero = scoreOf('Bhakoot') === 0;
    const rows2 = names.map((n) => {
      const row = [T(`gunmilan.${kootaKey[n]}`), localOf(n)?.maxScore ?? '', pv ? (pv.kootas[n]?.score ?? T('common.dash')) : T('common.dash')];
      row.push(localOf(n)?.score ?? T('common.dash'));
      return row;
    });
    rows2.push([T('gunPartner.total'), 36, pv ? pv.totalScore : T('common.dash'), match.local.totalScore]);
    gunPartnerPage = (
      <>
        <h3 className="bk-h3">{T('gunPartner.title')}</h3>
        <p className="bk-p">{T('gunPartner.role', { native: kundali.full_name, role: T(`gunPartner.${match.nativeRole}`) })}</p>
        <DataTable
          head={['', T('common.name'), T('common.dob'), T('common.pob'), T('gunPartner.moon')]}
          rows={[
            ['1', kundali.full_name, fmtDate(kundali.date_of_birth), kundali.place_of_birth, `${sg(match.native.moonSign)} · ${nk(match.native.nakshatra)}`],
            ['2', match.partner.fullName, fmtDate(match.partner.dateOfBirth), match.partner.placeOfBirth, `${sg(match.partner.moonSign)} · ${nk(match.partner.nakshatra)}`],
          ]}
          compact
        />
        <h3 className="bk-h3">{pv ? T('gunPartner.providerTitle') : T('gunPartner.localTitle')}</h3>
        <DataTable
          head={[T('gunPartner.koota'), T('gunPartner.max'), `${T('gunPartner.score')} (API)`, `${T('gunPartner.score')} (${T('gunPartner.localShort')})`]}
          rows={rows2}
          compact
        />
        <p className="bk-callout"><strong>{T('gunPartner.verdict', { verdict: T(`gunPartner.${verdictKey}`) })}</strong></p>
        <p className="bk-p">{nadiZero ? T('gunPartner.nadiDosha') : ''} {bhakootZero ? T('gunPartner.bhakootDosha') : ''} {!nadiZero && !bhakootZero ? T('gunPartner.noDosha') : ''}</p>
        <p className="bk-muted">
          {pv
            ? (match.consistent ? T('gunPartner.consistent') : T('gunPartner.inconsistent', { local: match.local.totalScore, provider: pv.totalScore }))
            : T('gunPartner.providerDown')}
        </p>
        <p className="bk-muted">{T('gunPartner.note')}</p>
      </>
    );
  }
  add('gunmilan', 'calculated', [
    <>
      <p className="bk-p">{T('gunmilan.intro')}</p>
      <h3 className="bk-h3">{T('gunmilan.attributes')}</h3>
      {ka ? (
        <DataTable
          className="bk-kv"
          rows={[
            [T('gunmilan.varna'), T(`koota.varnaV.${ka.varna}`)],
            [T('gunmilan.vashya'), T(`koota.vashyaV.${ka.vashya}`)],
            [T('gunmilan.gana'), T(`koota.ganaV.${ka.gana}`)],
            [T('gunmilan.yoni'), T(`koota.yoniV.${ka.yoni}`)],
            [T('gunmilan.nadi'), T(`koota.nadiV.${ka.nadi}`)],
            [T('gunmilan.rashiLord'), pl(ka.rashiLord)],
          ]}
        />
      ) : <Unavailable />}
      <h3 className="bk-h3">{T('gunmilan.kootaTitle')}</h3>
      <DataTable head={['#', T('common.name'), T('gunmilan.points'), '']} rows={kootas.map(([k, pts], i) => [i + 1, T(`gunmilan.${k}`), pts, T(`gunmilan.${descKey[k]}`)])} compact />
      {!match ? <p className="bk-callout">{T('gunmilan.scoreNA')}</p> : null}
    </>,
    ...(match ? [gunPartnerPage] : []),
  ], Boolean(ka));

  // 17-22. Life areas (two pages each)
  const houseLine = (h) => {
    const base = h.lordHouse
      ? T('area.houseLine', { house: H(h.house), themes: T(`houseThemes.${h.house}`), sign: sg(h.sign), lord: pl(h.lord), lordHouse: H(h.lordHouse), lordSign: sg(h.lordSign), dignity: dig(h.lordDignity), tone: tone(h.tone) })
      : T('houses.signText', { house: H(h.house), sign: sg(h.sign), lord: pl(h.lord) });
    return (
      <Block key={h.house} title={`${h.house} · ${T(`houseName.${h.house}`)}`}>
        <p className="bk-p">{base}</p>
        <p className="bk-p">{h.occupants.length ? T('area.occupants', { planets: list(h.occupants) }) : T('area.noOccupants')} {h.aspectedBy.length ? T('area.aspected', { planets: list(h.aspectedBy) }) : ''}</p>
      </Block>
    );
  };
  for (const area of AREAS) {
    const a = calc.interpretationAreas?.[area] || book?.interpretation?.lifeAreas?.[area];
    if (!a) { add(area, 'software', [<Unavailable />], false); continue; }
    const page1 = (
      <>
        <p className="bk-p">{T(`area.intro.${area}`)}</p>
        <h3 className="bk-h3">{T('area.housesRead')}</h3>
        {a.houses.map(houseLine)}
      </>
    );
    const page2 = (
      <>
        <h3 className="bk-h3">{T('area.significators')}</h3>
        {a.significators.map((s) => (
          <Block key={s.planet}>
            <p className="bk-p">{T('area.sigLine', { planet: pl(s.planet), themes: T(`planetThemes.${s.planet}`), house: H(s.house), sign: sg(s.sign), dignity: dig(s.dignity), tone: tone(s.tone) })}
              {s.shadbalaPercent != null ? ` ${T('area.sigStrength', { percent: Math.round(s.shadbalaPercent), state: T(s.shadbalaPercent >= 100 ? 'shadbala.strong' : 'shadbala.weak') })}` : ''}</p>
          </Block>
        ))}
        {a.lagnaLord ? <p className="bk-p">{T('area.lagnaLord', { planet: pl(a.lagnaLord.planet), house: H(a.lagnaLord.house), dignity: dig(a.lagnaLord.dignity), tone: tone(a.lagnaLord.tone) })}</p> : null}
        {area === 'marriage' ? <p className="bk-p">{a.mangalDosha == null ? T('area.mangalNA') : T('area.mangal', { state: a.mangalDosha ? T('common.present') : T('common.absent') })}</p> : null}
        <h3 className="bk-h3">{T('area.divisional')} {a.divisional.chart}</h3>
        {a.divisional.houses ? a.divisional.houses.map((dh) => (
          <p className="bk-p" key={dh.house}>
            {dh.occupants.length
              ? T('area.divLine', { chart: a.divisional.chart, purpose: T(`varga.${a.divisional.chart}.purpose`), house: H(dh.house), sign: sg(dh.sign), planets: list(dh.occupants) })
              : T('area.divEmpty', { chart: a.divisional.chart, purpose: T(`varga.${a.divisional.chart}.purpose`), house: H(dh.house), sign: sg(dh.sign) })}
          </p>
        )) : <p className="bk-p">{T('area.divNA', { chart: a.divisional.chart, purpose: T(`varga.${a.divisional.chart}.purpose`) })}</p>}
        <p className="bk-muted bk-disclaimer">{T('area.disclaimer')}</p>
      </>
    );
    add(area, 'software', [page1, page2]);
  }

  // 23. Transits
  const tr = calc.transits;
  if (tr?.status === 'available') {
    const rows = tr.data.transits.filter((x) => GRAHAS.includes(x.planet));
    const ss = calc.sadeSati;
    add('transits', 'mixed', [
      <>
        <p className="bk-p">{T('transits.intro')}</p>
        <p className="bk-muted">{T('transits.asOf', { date: fmtDate(tr.data.generatedAt) })}</p>
        <h3 className="bk-h3">{T('transits.table')}</h3>
        <DataTable
          head={[T('common.planet'), T('common.sign'), T('transits.natalHouse'), '']}
          rows={rows.map((x) => [pl(x.planet), sg(x.currentSign), x.houseFromNatalLagna, T('transits.line', { planet: pl(x.planet), sign: sg(x.currentSign), house: H(x.houseFromNatalLagna), themes: T(`houseThemes.${x.houseFromNatalLagna}`) })])}
          compact
        />
        <h3 className="bk-h3">{T('transits.sadeSati')}</h3>
        <p className="bk-p">{ss
          ? (ss.active ? T('transits.sadeSatiActive', { phase: T(`transits.${ss.phase}`), rel: H(ss.saturnFromMoon) }) : T('transits.sadeSatiInactive'))
          : T('transits.unavailable')}</p>
      </>,
    ]);
  } else {
    add('transits', 'mixed', [<><p className="bk-p">{T('transits.intro')}</p><Unavailable message={T('transits.unavailable')} reason={tr?.reason} /></>], false);
  }

  // 24. Remedies
  const rem = book?.interpretation?.remedies;
  const flagged = rem?.planets || [];
  const remedyCard = (p) => (
    <Block key={p.planet} title={pl(p.planet)}>
      <ul className="bk-list">
        {p.reasons.map((r, i) => <li key={i}>{pl(p.planet)} {T(`remedies.reasons.${r.type}`, { house: H(r.house), percent: r.percent != null ? Math.round(r.percent) : '', phase: r.phase ? T(`transits.${r.phase}`) : '' })}.</li>)}
      </ul>
      <DataTable
        className="bk-kv bk-kv-2"
        compact
        rows={[['deity', 'day'], ['mantra', 'fast'], ['gem', 'metal'], ['colour', 'charity']].map((pair) =>
          pair.flatMap((k) => [T(`remedies.${k}`), T(`remedyPlanet.${p.planet}.${k}`)]))}
      />
    </Block>
  );
  const remedyPages = [];
  const flaggedChunks = chunk(flagged, 3);
  if (flaggedChunks.length === 0) {
    remedyPages.push(<><p className="bk-p">{T('remedies.intro')}</p><p className="bk-p">{T('remedies.none')}</p></>);
  } else {
    flaggedChunks.forEach((g, i) => remedyPages.push(
      <>
        {i === 0 ? <p className="bk-p">{T('remedies.intro')}</p> : null}
        {i === 0 ? <h3 className="bk-h3">{T('remedies.flagged')}</h3> : null}
        {g.map(remedyCard)}
        {i === flaggedChunks.length - 1 ? <p className="bk-muted">{T('remedies.gemNote')}</p> : null}
      </>
    ));
  }
  const remedyTextFor = (k) => textOf('remedyDosha', k, '');
  const doshaKeys = [...new Set((rem?.doshas || []).map((d) => nameKey(d)))].filter((k) => remedyTextFor(k));
  remedyPages.push(
    <>
      <h3 className="bk-h3">{T('remedies.doshaTitle')}</h3>
      {doshaKeys.length === 0 && !(calc.sadeSati?.active) ? <p className="bk-p">{T('common.none')}</p> : null}
      <ul className="bk-list">
        {doshaKeys.map((k) => (
          <li key={k}><strong>{doshaName(k, k)}:</strong> {remedyTextFor(k)}</li>
        ))}
        {calc.sadeSati?.active ? <li><strong>{T('transits.sadeSati')}:</strong> {T('remedyDosha.sadesati')}</li> : null}
      </ul>
      <h3 className="bk-h3">{T('remedies.general')}</h3>
      <ul className="bk-list">{['g1', 'g2', 'g3', 'g4'].map((g) => <li key={g}>{T(`remedies.generalList.${g}`)}</li>)}</ul>
      <p className="bk-callout">{T('remedies.disclaimer')}</p>
    </>
  );
  add('remedies', 'software', remedyPages);

  const ctx = {
    T, t, pl, sg, nk, list, fmtDate, dig, tone, H, Block, kundali, book, calc, strengthOf, yogaName, doshaName,
  };
  buildExtraChapters(ctx, add);

  const ORDER = [
    'glance', 'birth', 'lagna', 'nakshatra', 'planets', 'planetwise', 'functional', 'karakas', 'd1', 'bhava', 'vargas',
    'houses', 'aspects', 'yogas', 'doshas', 'shadbala', 'dasha', 'dashaphala', 'ashtakavarga', 'panchang', 'gunmilan',
    ...AREAS, 'transits', 'remedies',
  ];
  return ORDER.map((id) => chapters.find((c) => c.id === id)).filter(Boolean);
}
