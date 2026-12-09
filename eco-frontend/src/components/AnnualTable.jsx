import { POLLUTANT_LABELS, num, unitLabel } from '../utils/eco';

function limitText(l) {
  if (!l) return null;
  const allowed = l.allowed === null || l.allowed === undefined ? '' : ` (доп. ${l.allowed})`;
  return `${l.exceedances}${allowed}`;
}

// Таблиця річних показників станції за речовинами
export default function AnnualTable({ pollutants }) {
  return (
    <div className="table-wrap">
      <table className="data-table annual-table">
        <thead>
          <tr>
            <th>Речовина</th>
            <th className="num">Річна середня</th>
            <th className="num">Повнота, %</th>
            <th className="num">Медіана доб.</th>
            <th className="num">Мін / макс доб.</th>
            <th className="num">P90.4</th>
            <th className="num">P98</th>
            <th className="num">ГДК с.д.</th>
            <th className="num">Діб &gt; ГДК с.д.</th>
            <th className="num">Годин &gt; ГДК м.р.</th>
            <th>Порядок 827: перевищень</th>
            <th className="num">Відкинуто</th>
          </tr>
        </thead>
        <tbody>
          {pollutants.map((p) => {
            const lims = [
              p.limits.hour && `год: ${limitText(p.limits.hour)}`,
              p.limits.day && `доба: ${limitText(p.limits.day)}`,
              p.limits['8h'] && `8 год: ${limitText(p.limits['8h'])}`,
              p.limits.year && `рік: ${p.limits.year.violated ? 'перевищено' : 'не перевищено'}`,
            ].filter(Boolean);
            const violated = Object.values(p.limits).some((l) => l?.violated);
            const rejected = p.cleaning.invalid + p.cleaning.suspect;
            return (
              <tr key={p.pollutant}>
                <td><b>{POLLUTANT_LABELS[p.pollutant]}</b>, <span className="unit">{unitLabel(p.unit)}</span></td>
                <td className="num">{num(p.annual_mean, 3)}{!p.complete && <span className="warn" title="повнота менше 90 %"> *</span>}</td>
                <td className="num">{num(p.completeness, 1)}<div className="ci">{p.daily.complete_days} повних діб</div></td>
                <td className="num">{num(p.daily.median, 3)}</td>
                <td className="num">{num(p.daily.min, 3)} / {num(p.daily.max, 3)}</td>
                <td className="num">{num(p.daily.p90_4, 3)}</td>
                <td className="num">{num(p.daily.p98, 3)}</td>
                <td className="num">{num(p.gdk.sd, 3)}</td>
                <td className="num">{p.gdk.days_over_sd}</td>
                <td className="num">{p.gdk.hours_over_mr}</td>
                <td className={`limits ${violated ? 'limit-bad' : 'limit-ok'}`}>{lims.map((l) => <div key={l}>{l}</div>)}</td>
                <td className="num" title={Object.entries(p.cleaning.reasons).map(([r, n]) => `${r}: ${n}`).join('\n')}>{rejected}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
