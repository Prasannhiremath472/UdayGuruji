import { useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import '../../book/registerBookI18n';
import KundaliBook from '../../book/KundaliBook';
import { getKundaliById, getKundaliBook } from '../../services/kundaliService';
import '../../book/book.css';

const LANGS = [
  { code: 'en', label: 'EN' },
  { code: 'hi', label: 'हि' },
  { code: 'mr', label: 'म' },
];

/**
 * Chrome-less, print-ready Kundali book. The first request for a kundali
 * generates the book data on the server (cached afterwards); the page then
 * lays it out as fixed A4 sheets for "Save as PDF".
 */
export default function KundaliBookPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const accessToken = searchParams.get('accessToken');
  const autoPrint = searchParams.get('autoprint') === '1';
  const { t, i18n } = useTranslation();

  const [state, setState] = useState({ status: 'loading', kundali: null, book: null, error: null });
  const [pageCount, setPageCount] = useState(0);

  const load = useCallback(() => {
    let cancelled = false;
    setState({ status: 'loading', kundali: null, book: null, error: null });
    Promise.all([getKundaliById(id, accessToken), getKundaliBook(id, accessToken)])
      .then(([kundali, book]) => {
        if (!cancelled) setState({ status: 'ready', kundali, book, error: null });
      })
      .catch((err) => {
        if (!cancelled) {
          setState({ status: 'error', kundali: null, book: null, error: err.response?.data?.message || err.message });
        }
      });
    return () => { cancelled = true; };
  }, [id, accessToken]);

  useEffect(() => load(), [load]);

  useEffect(() => {
    if (!autoPrint || state.status !== 'ready') return undefined;
    // Allow fonts and SVG charts to settle before the print dialog opens.
    const timer = setTimeout(() => window.print(), 1500);
    return () => clearTimeout(timer);
  }, [autoPrint, state.status]);

  useEffect(() => {
    document.title = state.kundali ? `Kundali Book - ${state.kundali.full_name}` : 'Kundali Book';
  }, [state.kundali]);

  if (state.status === 'loading') {
    return <div className="bk-status">{t('kbook.toolbar.loading')}</div>;
  }
  if (state.status === 'error') {
    return (
      <div className="bk-status">
        <p>{t('kbook.toolbar.error')}</p>
        <p style={{ opacity: 0.7 }}>{state.error}</p>
        <button type="button" onClick={load}>{t('kbook.toolbar.retry')}</button>
      </div>
    );
  }

  return (
    <>
      <div className="bk-toolbar">
        <span>{t('kbook.toolbar.language')}:</span>
        {LANGS.map((l) => (
          <button key={l.code} type="button" aria-pressed={i18n.language === l.code} onClick={() => i18n.changeLanguage(l.code)}>
            {l.label}
          </button>
        ))}
        <button type="button" className="bk-print" onClick={() => window.print()}>
          {t('kbook.toolbar.print')}{pageCount ? ` (${t('kbook.toolbar.pages', { n: pageCount })})` : ''}
        </button>
        <span className="bk-toolbar-hint">{t('kbook.toolbar.hint')}</span>
      </div>
      <KundaliBook kundali={state.kundali} book={state.book} onPageCount={setPageCount} />
    </>
  );
}
