import { useTranslation } from 'react-i18next';

/** One fixed-size A4 sheet. Content is chunked by the chapter builders so it never overflows. */
export default function BookPage({ number, title, source, brand, children, className = '' }) {
  const { t } = useTranslation();
  return (
    <section className={`bk-page ${className}`} data-page={number}>
      <header className="bk-page-head">
        <span className="bk-page-title">{title}</span>
        {source ? <span className={`bk-chip bk-chip-${source}`}>{t(`kbook.source.${source}`)}</span> : null}
      </header>
      <div className="bk-page-body">{children}</div>
      <footer className="bk-page-foot">
        <span>{t('kbook.footer.brandLine', { site: brand })}</span>
        <span className="bk-page-num">{number}</span>
      </footer>
    </section>
  );
}

export function DataTable({ head, rows, className = '', compact = false }) {
  return (
    <table className={`bk-table ${compact ? 'bk-table-compact' : ''} ${className}`}>
      {head ? (
        <thead>
          <tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr>
        </thead>
      ) : null}
      <tbody>
        {rows.map((row, ri) => (
          <tr key={ri}>{row.map((cell, ci) => <td key={ci}>{cell}</td>)}</tr>
        ))}
      </tbody>
    </table>
  );
}

export function Unavailable({ message, reason }) {
  const { t } = useTranslation();
  return (
    <div className="bk-unavailable">
      <strong>{t('kbook.unavailable.title')}</strong>
      <p>{message || t('kbook.unavailable.noData')}</p>
      {reason ? <p className="bk-muted">{t('kbook.unavailable.reason')}: {reason}</p> : null}
    </div>
  );
}
