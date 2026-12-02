import { useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import '../../book/registerBookI18n';
import KundaliBook from '../../book/KundaliBook';
import { getKundaliById, getKundaliBook, compareBookPartner } from '../../services/kundaliService';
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
  const [match, setMatch] = useState(null);
  const [partnerOpen, setPartnerOpen] = useState(false);
  const [partnerForm, setPartnerForm] = useState({ fullName: '', dateOfBirth: '', timeOfBirth: '', placeOfBirth: '' });
  const [partnerState, setPartnerState] = useState({ busy: false, error: null });

  const updatePartner = (field) => (e) => setPartnerForm((f) => ({ ...f, [field]: e.target.value }));
  const submitPartner = async (e) => {
    e.preventDefault();
    setPartnerState({ busy: true, error: null });
    try {
      const result = await compareBookPartner(id, accessToken, partnerForm);
      setMatch(result);
      setPartnerOpen(false);
      setPartnerState({ busy: false, error: null });
    } catch (err) {
      const detail = err.response?.data?.errors?.[0]?.message || err.response?.data?.message;
      setPartnerState({ busy: false, error: detail || t('kbook.toolbar2.partnerError') });
    }
  };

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
        {match ? (
          <button type="button" onClick={() => setMatch(null)}>{t('kbook.toolbar2.partnerRemove')}</button>
        ) : (
          <button type="button" className="bk-partner-open" onClick={() => setPartnerOpen((o) => !o)}>{t('kbook.toolbar2.partnerButton')}</button>
        )}
        <span className="bk-toolbar-hint">{t('kbook.toolbar.hint')}</span>
        {partnerOpen && !match ? (
          <form className="bk-partner" onSubmit={submitPartner}>
            <strong>{t('kbook.toolbar2.partnerTitle')}</strong>
            <input name="partnerName" required minLength={2} maxLength={150} placeholder={t('kbook.toolbar2.partnerName')} aria-label={t('kbook.toolbar2.partnerName')} value={partnerForm.fullName} onChange={updatePartner('fullName')} />
            <input name="partnerDob" type="date" required max={new Date().toISOString().slice(0, 10)} aria-label={t('kbook.toolbar2.partnerDob')} value={partnerForm.dateOfBirth} onChange={updatePartner('dateOfBirth')} />
            <input name="partnerTob" type="time" required aria-label={t('kbook.toolbar2.partnerTob')} value={partnerForm.timeOfBirth} onChange={updatePartner('timeOfBirth')} />
            <input name="partnerPob" required minLength={2} maxLength={255} placeholder={t('kbook.toolbar2.partnerPob')} aria-label={t('kbook.toolbar2.partnerPob')} value={partnerForm.placeOfBirth} onChange={updatePartner('placeOfBirth')} />
            <button type="submit" className="bk-print bk-partner-go" disabled={partnerState.busy}>
              {partnerState.busy ? t('kbook.toolbar2.partnerWorking') : t('kbook.toolbar2.partnerGo')}
            </button>
            <button type="button" onClick={() => setPartnerOpen(false)}>{t('kbook.toolbar2.partnerCancel')}</button>
            <span className="bk-toolbar-hint">{t('kbook.toolbar2.partnerPrivacy')}</span>
            {partnerState.error ? <span className="bk-toolbar-hint bk-error" role="alert">{partnerState.error}</span> : null}
          </form>
        ) : null}
      </div>
      <KundaliBook kundali={state.kundali} book={state.book} match={match} onPageCount={setPageCount} />
    </>
  );
}
