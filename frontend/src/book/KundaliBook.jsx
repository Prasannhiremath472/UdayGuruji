import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useBrand } from '../context/BrandContext';
import BookPage, { DataTable } from './BookPage';
import { buildChapters } from './chapters';
import { planBook, formatTime } from './bookUtils';
import './book.css';

const FRONT_PAGES = 3; // cover, contents, about

/** Screen-only: scale the fixed A4 sheets down to fit narrow viewports. */
function useFitScale() {
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const A4_PX = 794; // 210mm at 96dpi
    const update = () => setScale(Math.min(1, (window.innerWidth - 16) / A4_PX));
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  return scale;
}

export default function KundaliBook({ kundali, book, match, onPageCount }) {
  const { t, i18n } = useTranslation();
  const { brand } = useBrand();
  const lang = i18n.language;
  const scale = useFitScale();
  const T = (key, opts) => t(`kbook.${key}`, opts);

  const chapters = useMemo(
    () => buildChapters({ kundali, book, t, lang, match }),
    [kundali, book, t, lang, match]
  );
  const { toc, totalPages } = planBook(
    FRONT_PAGES,
    chapters.map((c) => ({ id: c.id, pageCount: c.pages.length }))
  );

  useEffect(() => {
    if (onPageCount) onPageCount(totalPages);
  }, [totalPages, onPageCount]);

  const siteName = brand.site_name || 'UdayGuruji Kundali';
  const unavailable = chapters.filter((c) => !c.available).map((c) => T(`ch.${c.id}`));
  const sources = ['provider', 'calculated', 'software', 'mixed'];
  const generated = new Date(kundali.created_at || Date.now()).toLocaleDateString(
    lang === 'hi' ? 'hi-IN' : lang === 'mr' ? 'mr-IN' : 'en-IN',
    { day: '2-digit', month: 'long', year: 'numeric' }
  );

  const pages = [];

  // Cover
  pages.push(
    <section key="cover" className="bk-page bk-cover" data-page="1">
      <div className="bk-cover-frame">
        <p className="bk-cover-invocation">॥ श्री ॥</p>
        <img src={brand.logo_url || '/udaygurujilogo.png'} alt={siteName} className="bk-cover-logo" />
        <h1 className="bk-cover-title">{T('cover.title')}</h1>
        <p className="bk-cover-sub">{T('cover.subtitle')}</p>
        <div className="bk-cover-rule" />
        <p className="bk-cover-label">{T('cover.preparedFor')}</p>
        <p className="bk-cover-name">{kundali.full_name}</p>
        <p className="bk-cover-born">
          {T('cover.born')}: {new Date(`${String(kundali.date_of_birth).slice(0, 10)}T00:00:00`).toLocaleDateString(lang === 'hi' ? 'hi-IN' : lang === 'mr' ? 'mr-IN' : 'en-IN', { day: '2-digit', month: 'long', year: 'numeric' })}, {formatTime(kundali.time_of_birth)}
        </p>
        <p className="bk-cover-born">{kundali.place_of_birth}</p>
        <p className="bk-cover-brand">{siteName}</p>
        <p className="bk-cover-gen">{T('cover.generated')}: {generated}</p>
      </div>
    </section>
  );

  // Contents
  pages.push(
    <BookPage key="toc" number={2} title={T('common.contents')} brand={siteName}>
      <ol className="bk-toc">
        {toc.map((entry, i) => {
          const chapter = chapters.find((c) => c.id === entry.id);
          return (
            <li key={entry.id}>
              <span className="bk-toc-no">{i + 1}</span>
              <span className="bk-toc-title">
                {T(`ch.${entry.id}`)}
                {!chapter.available ? <em className="bk-muted"> ({T('source.unavailable')})</em> : null}
              </span>
              <span className="bk-toc-dots" />
              <span className="bk-toc-page">{entry.startPage}</span>
            </li>
          );
        })}
      </ol>
      <p className="bk-muted bk-toc-total">{T('toolbar.pages', { n: totalPages })}</p>
    </BookPage>
  );

  // About
  pages.push(
    <BookPage key="about" number={3} title={T('about.title')} brand={siteName}>
      <p className="bk-p">{T('about.p1')}</p>
      <p className="bk-p">{T('about.p2')}</p>
      <p className="bk-p">{T('about.p3')}</p>
      <h3 className="bk-h3">{T('about.legend')}</h3>
      <ul className="bk-legend">
        {sources.map((s) => (
          <li key={s}><span className={`bk-chip bk-chip-${s}`}>{T(`source.${s}`)}</span></li>
        ))}
      </ul>
      <h3 className="bk-h3">{T('about.settings')}</h3>
      <DataTable
        className="bk-kv"
        compact
        rows={[
          [T('common.ayanamsha'), 'Lahiri (Chitrapaksha)'],
          [T('common.observation'), 'Topocentric'],
          [T('about.asOf'), book?.meta?.asOf || '—'],
        ]}
      />
      {unavailable.length ? (
        <>
          <h3 className="bk-h3">{T('about.unavailableList')}</h3>
          <ul className="bk-list">{unavailable.map((u) => <li key={u}>{u}</li>)}</ul>
        </>
      ) : null}
      <p className="bk-callout">{T('about.p4')}</p>
    </BookPage>
  );

  // Chapters
  chapters.forEach((chapter, ci) => {
    const entry = toc.find((e) => e.id === chapter.id);
    chapter.pages.forEach((content, pi) => {
      const title = `${ci + 1}. ${T(`ch.${chapter.id}`)}${chapter.pages.length > 1 ? ` (${pi + 1}/${chapter.pages.length})` : ''}`;
      pages.push(
        <BookPage
          key={`${chapter.id}-${pi}`}
          number={entry.startPage + pi}
          title={title}
          source={chapter.available ? chapter.source : 'unavailable'}
          brand={siteName}
        >
          {content}
        </BookPage>
      );
    });
  });

  return (
    <div className="bk-root" lang={lang} style={{ '--bk-scale': scale }}>
      <div className="bk-sheets">{pages}</div>
    </div>
  );
}
