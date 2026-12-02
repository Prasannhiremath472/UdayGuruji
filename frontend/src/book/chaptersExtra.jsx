import { DataTable, Unavailable } from './BookPage';
import { chunk, formatDegree, canonicalNakshatra, nakshatraLord } from './bookUtils';

const CLASSICAL = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];

/**
 * Chapters added after the first release: Kundali at a Glance, Janma
 * Nakshatra profile, functional nature (with combustion and Vargottama),
 * Jaimini karakas and the Dasha Phala. `c` is the shared context built in
 * chapters.jsx; `add(id, source, pages, available)` registers a chapter.
 */
export function buildExtraChapters(c, add) {
  const { T, t, pl, sg, nk, list, fmtDate, dig, tone, H, Block, kundali, book, calc, yogaName, doshaName } = c;
  const fn = calc.functionalNature;
  const jm = calc.jaimini;
  const asc = book?.provider?.ascendant;
  const cur = calc.dasha?.current;
  const bal = calc.dasha?.balance;
  const dash = T('common.dash');

  // At a glance ------------------------------------------------------------
  const sbData = book?.provider?.shadbala?.status === 'available' ? book.provider.shadbala.data.summary : null;
  const ranked = sbData ? [...CLASSICAL].sort((a, b) => sbData[b].percentage_strength - sbData[a].percentage_strength) : null;
  const yogaNames = [...(kundali.yogas || []).map((y) => yogaName(y.yoga_name)), ...(calc.extraYogas || []).map((y) => yogaName(y.key, y.name))];
  const doshaNames = [
    ...(kundali.doshas || []).filter((d) => d.present).map((d) => doshaName(d.dosha_name)),
    ...(calc.extraDoshas || []).map((d) => doshaName(d.key, d.name)),
  ];
  const ss = calc.sadeSati;
  add('glance', 'mixed', [
    <>
      <p className="bk-p">{T('glance.intro')}</p>
      <DataTable
        className="bk-kv"
        rows={[
          [T('glance.lagna'), `${sg(kundali.lagna)}${asc?.status === 'available' ? ` · ${formatDegree(asc.data.degree)}` : ''}`],
          [T('glance.rashi'), sg(kundali.rashi)],
          [T('glance.nakshatra'), `${nk(kundali.nakshatra)} · ${T('common.pada')} ${kundali.nakshatra_pada}`],
          [T('glance.lagnaLord'), fn ? pl(fn.lagnaLord) : dash],
          [T('glance.yogakaraka'), fn?.yogakaraka?.length ? list(fn.yogakaraka) : T('common.none')],
          [T('glance.atmakaraka'), jm?.karakas?.[0] ? pl(jm.karakas[0].planet) : dash],
          [T('glance.dasha'), cur ? `${pl(cur.maha.planet)} – ${cur.antar ? pl(cur.antar.planet) : dash} – ${cur.pratyantar ? pl(cur.pratyantar.planet) : dash}` : dash],
          [T('glance.balance'), bal ? T('dashaPhala.balance', { planet: pl(bal.planet), years: bal.years, months: bal.months, days: bal.days }) : dash],
          [T('glance.strongest'), ranked ? `${pl(ranked[0])} (${Math.round(sbData[ranked[0]].percentage_strength)}%)` : dash],
          [T('glance.weakest'), ranked ? `${pl(ranked[6])} (${Math.round(sbData[ranked[6]].percentage_strength)}%)` : dash],
          [T('glance.yogas'), yogaNames.length ? `${yogaNames.length}: ${yogaNames.join(', ')}` : T('common.none')],
          [T('glance.doshas'), doshaNames.length ? doshaNames.join(', ') : T('common.none')],
          [T('glance.sadeSati'), ss ? (ss.active ? T('glance.active', { phase: T(`transits.${ss.phase}`) }) : T('glance.inactive')) : dash],
          [T('glance.vargottama'), calc.vargottama == null ? dash : calc.vargottama.length ? list(calc.vargottama) : T('common.none')],
          [T('glance.combust'), calc.combustion?.length ? (calc.combustion.filter((x) => x.combust).length ? list(calc.combustion.filter((x) => x.combust).map((x) => x.planet)) : T('common.none')) : dash],
        ]}
      />
    </>,
  ]);

  // Janma Nakshatra profile --------------------------------------------------
  const ka = calc.kootaAttributes;
  const nakBlock = (key, name, pada, lordPlanet, extraRows) => {
    const canon = canonicalNakshatra(name);
    const info = (field) => t(`kbook.nakshatraInfo.${canon}.${field}`, { defaultValue: '' });
    return (
      <Block title={`${T(key)}: ${nk(name)} · ${T('common.pada')} ${pada}`}>
        <DataTable
          className="bk-kv"
          compact
          rows={[
            [T('nakProfile.lord'), lordPlanet ? pl(lordPlanet) : dash],
            [T('nakProfile.deity'), info('deity') || dash],
            [T('nakProfile.symbol'), info('symbol') || dash],
            ...extraRows,
          ]}
        />
        {info('text') ? <p className="bk-p"><strong>{T('nakProfile.about')}:</strong> {info('text')}</p> : null}
      </Block>
    );
  };
  const nakPages = [
    <>
      <p className="bk-p">{T('nakProfile.intro')}</p>
      {nakBlock('lagna.nakTitle', kundali.nakshatra, kundali.nakshatra_pada, nakshatraLord(canonicalNakshatra(kundali.nakshatra)), ka ? [
        [T('nakProfile.gana'), T(`koota.ganaV.${ka.gana}`)],
        [T('nakProfile.yoni'), T(`koota.yoniV.${ka.yoni}`)],
        [T('nakProfile.nadi'), T(`koota.nadiV.${ka.nadi}`)],
      ] : [])}
      {asc?.status === 'available' && asc.data.nakshatra
        ? nakBlock('lagna2.nakshatra', asc.data.nakshatra, asc.data.pada, asc.data.nakshatraLord, [])
        : <Unavailable message={T('lagna2.unavailable')} />}
    </>,
  ];
  add('nakshatra', 'mixed', nakPages);

  // Functional nature, combustion, Vargottama --------------------------------
  if (fn) {
    const roleOf = (p) => {
      const roles = [];
      if (fn.yogakaraka.includes(p)) roles.push(T('functional.yogakaraka'));
      else if (fn.benefics.includes(p)) roles.push(T('functional.benefic'));
      else if (fn.malefics.includes(p)) roles.push(T('functional.malefic'));
      else roles.push(T('functional.neutral'));
      if (fn.marakas.includes(p)) roles.push(T('functional.maraka'));
      return roles.join('; ');
    };
    const comb = calc.combustion || [];
    add('functional', 'calculated', [
      <>
        <p className="bk-p">{T('functional.intro')}</p>
        <h3 className="bk-h3">{T('functional.table')}</h3>
        <DataTable
          head={[T('common.planet'), T('functional.owned'), T('functional.role')]}
          rows={CLASSICAL.map((p) => [pl(p), (fn.ownedHouses[p] || []).join(', ') || dash, roleOf(p)])}
          compact
        />
        <p className="bk-p">{fn.yogakaraka.length ? T('functional.yogakarakaText', { planets: list(fn.yogakaraka) }) : T('functional.noYogakaraka')}</p>
        <p className="bk-p">{T('functional.lagnaLordText', { planet: pl(fn.lagnaLord) })} {T('functional.eighthText', { planet: pl(fn.eighthLord) })}</p>
        <h3 className="bk-h3">{T('functional.combustTitle')}</h3>
        <p className="bk-muted">{T('functional.combustIntro')}</p>
        {comb.length ? (
          <DataTable
            head={[T('common.planet'), T('functional.separation'), T('functional.orb'), T('functional.state')]}
            rows={comb.map((x) => [pl(x.planet), `${x.separation}°`, `${x.orb}°`, x.combust ? T('functional.combust') : T('functional.free')])}
            compact
          />
        ) : null}
        <h3 className="bk-h3">{T('functional.vargottamaTitle')}</h3>
        <p className="bk-p">
          {calc.vargottama == null ? T('functional.vargottamaNA')
            : calc.vargottama.length ? T('functional.vargottamaText', { planets: list(calc.vargottama) }) : T('functional.vargottamaNone')}
        </p>
      </>,
    ]);
  } else {
    add('functional', 'calculated', [<Unavailable />], false);
  }

  // Jaimini karakas -----------------------------------------------------------
  if (jm?.karakas?.length) {
    add('karakas', 'calculated', [
      <>
        <p className="bk-p">{T('karakas.intro')}</p>
        <h3 className="bk-h3">{T('karakas.table')}</h3>
        <DataTable
          head={[T('karakas.karaka'), T('karakas.planet'), T('karakas.degree'), T('karakas.meaning')]}
          rows={jm.karakas.map((k) => [T(`karakas.${k.karaka}`), pl(k.planet), formatDegree(k.degree), T(`karakas.${k.karaka}M`)])}
        />
        <h3 className="bk-h3">{T('karakas.karakamsa')}</h3>
        <p className="bk-p">
          {jm.karakamsa ? T('karakas.karakamsaText', { planet: pl(jm.karakamsa.planet), sign: sg(jm.karakamsa.sign) }) : T('karakas.karakamsaNA')}
        </p>
      </>,
    ]);
  } else {
    add('karakas', 'calculated', [<Unavailable />], false);
  }

  // Dasha Phala ---------------------------------------------------------------
  const analysis = calc.dasha?.analysis || [];
  if (analysis.length) {
    const card = (m) => {
      const strength = m.shadbalaPercent != null ? ` ${T('dashaPhala.strength', { percent: Math.round(m.shadbalaPercent) })}` : '';
      return (
        <Block key={m.planet + m.startDate} title={`${T('dashaPhala.period', { planet: pl(m.planet), from: fmtDate(m.startDate), to: fmtDate(m.endDate) })}${m.isCurrent ? ` — ${T('dashaPhala.running')}` : ''}`}>
          <p className="bk-p"><strong>{T('dashaPhala.themes')}:</strong> {T(`dashaNature.${m.planet}`)}</p>
          <p className="bk-p">
            {m.dispositor
              ? T('dashaPhala.nodeLine', { planet: pl(m.planet), dispositor: pl(m.dispositor), sign: sg(m.sign), house: H(m.house) })
              : T('dashaPhala.line', { planet: pl(m.planet), owned: m.owned.join(', ') || dash, house: H(m.house), sign: sg(m.sign), dignity: dig(m.dignity) || T('dignity.neutral'), nature: T(`dashaPhala.natures.${m.nature}`) })}
            {strength} {tone(m.tone)}
          </p>
        </Block>
      );
    };
    const pages = chunk(analysis, 3).map((g, i) => (
      <>
        {i === 0 ? <p className="bk-p">{T('dashaPhala.intro')}</p> : null}
        {i === 0 && bal ? <p className="bk-callout">{T('dashaPhala.balance', { planet: pl(bal.planet), years: bal.years, months: bal.months, days: bal.days })}</p> : null}
        {g.map(card)}
      </>
    ));
    add('dashaphala', 'software', pages);
  } else {
    add('dashaphala', 'software', [<Unavailable />], false);
  }

}
