import { useTranslation } from 'react-i18next';
import { houseSignNumber, planetsBySign, SOUTH_CELLS } from './bookUtils';

// North Indian chart: a 300x300 square with both diagonals and the inner
// diamond. House 1 is the top diamond; houses run anticlockwise. Each entry
// is { planet text centre, sign-number position }.
const NORTH_HOUSES = {
  1: { text: [150, 78], sign: [150, 136] },
  2: { text: [75, 30], sign: [75, 58] },
  3: { text: [30, 75], sign: [52, 82] },
  4: { text: [75, 150], sign: [124, 154] },
  5: { text: [30, 225], sign: [52, 222] },
  6: { text: [75, 272], sign: [75, 246] },
  7: { text: [150, 225], sign: [150, 172] },
  8: { text: [225, 272], sign: [225, 246] },
  9: { text: [270, 225], sign: [248, 222] },
  10: { text: [225, 150], sign: [176, 154] },
  11: { text: [270, 75], sign: [248, 82] },
  12: { text: [225, 30], sign: [225, 58] },
};

const CELL = 75;

/** Packs labels into lines of at most `maxChars` characters so text stays inside its house. */
function wrapLabels(labels, maxChars) {
  const lines = [];
  for (const label of labels) {
    const last = lines[lines.length - 1];
    if (last !== undefined && `${last} ${label}`.length <= maxChars) lines[lines.length - 1] = `${last} ${label}`;
    else lines.push(label);
  }
  return lines;
}

function PlanetLines({ list, x, y, t, maxChars = 9, fontSize = 15 }) {
  const labels = list.map((p) => `${t(`kbook.abbr.${p.planet}`)}${p.retrograde ? '(' + t('kbook.common.retroShort') + ')' : ''}`);
  let lines = wrapLabels(labels, maxChars);
  // A crowded house (e.g. D2 puts most planets in two signs): shrink and widen the lines to fit.
  if (lines.length > 3) {
    fontSize = Math.round(fontSize * 0.8);
    lines = wrapLabels(labels, Math.round(maxChars * 1.5));
  }
  const lineHeight = fontSize + 2;
  const startY = y - ((lines.length - 1) * lineHeight) / 2;
  return (
    <text x={x} textAnchor="middle" className="bk-chart-planets" style={{ fontSize }}>
      {lines.map((line, i) => (
        <tspan key={i} x={x} y={startY + i * lineHeight + fontSize / 3}>{line}</tspan>
      ))}
    </text>
  );
}

/**
 * @param {number} ascSign Lagna sign number (1..12)
 * @param {{planet: string, sign: number, retrograde?: boolean}[]} planets
 * @param {'north'|'south'} variant
 */
export default function BookChart({ ascSign, planets, variant = 'north', label }) {
  const { t } = useTranslation();
  const bySign = planetsBySign(planets);

  if (variant === 'south') {
    return (
      <svg viewBox="0 0 300 300" className="bk-chart" role="img" aria-label={label}>
        <rect x="1" y="1" width="298" height="298" className="bk-chart-frame" />
        <rect x="76" y="76" width="148" height="148" className="bk-chart-centre" />
        {Object.entries(SOUTH_CELLS).map(([sign, [col, row]]) => {
          const x = col * CELL;
          const y = row * CELL;
          const list = bySign[sign] || [];
          const isAsc = Number(sign) === ascSign;
          return (
            <g key={sign}>
              <rect x={x} y={y} width={CELL} height={CELL} className="bk-chart-cell" />
              <text x={x + 5} y={y + 12} className="bk-chart-sign">{sign}</text>
              {isAsc ? <line x1={x} y1={y} x2={x + 22} y2={y + 22} className="bk-chart-asc-line" /> : null}
              {isAsc ? <text x={x + CELL - 4} y={y + 12} textAnchor="end" className="bk-chart-asc">{t('kbook.abbr.Asc')}</text> : null}
              <PlanetLines list={list} x={x + CELL / 2} y={y + CELL / 2 + 6} t={t} maxChars={9} fontSize={13} />
            </g>
          );
        })}
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 300 300" className="bk-chart" role="img" aria-label={label}>
      <rect x="1" y="1" width="298" height="298" className="bk-chart-frame" />
      <line x1="1" y1="1" x2="299" y2="299" className="bk-chart-line" />
      <line x1="299" y1="1" x2="1" y2="299" className="bk-chart-line" />
      <polygon points="150,1 299,150 150,299 1,150" className="bk-chart-diamond" />
      {Object.entries(NORTH_HOUSES).map(([house, pos]) => {
        const sign = houseSignNumber(ascSign, Number(house));
        const list = bySign[sign] || [];
        return (
          <g key={house}>
            <text x={pos.sign[0]} y={pos.sign[1]} textAnchor="middle" className={`bk-chart-sign ${house === '1' ? 'bk-chart-sign-asc' : ''}`}>
              {sign}
            </text>
            <PlanetLines list={list} x={pos.text[0]} y={pos.text[1]} t={t} maxChars={[1, 4, 7, 10].includes(Number(house)) ? 12 : 8} fontSize={13} />
          </g>
        );
      })}
    </svg>
  );
}
