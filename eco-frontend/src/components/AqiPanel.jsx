import { POLLUTANT_LABELS, num, textOn } from '../utils/eco';

// Плашка індексу якості повітря (наказ № 590): колір і назва категорії з довідника aqi-ua.json
export default function AqiPanel({ aqi }) {
  if (!aqi) return null;
  const c = aqi.category;
  return (
    <div className="aqi-panel">
      {c ? (
        <div className="aqi-main" style={{ backgroundColor: c.color, color: textOn(c.color) }}>
          <div className="aqi-label">Індекс якості повітря</div>
          <div className="aqi-name">{c.name}</div>
          <div className="aqi-meta">
            {new Date(aqi.measured_at).toLocaleString('uk-UA')} · визначальна речовина: {POLLUTANT_LABELS[aqi.dominant]}
          </div>
        </div>
      ) : (
        <div className="aqi-main aqi-empty">Немає даних для індексу</div>
      )}
      <div className="aqi-subs">
        {aqi.sub.map((s) => (
          <div key={s.pollutant} className="aqi-sub" style={{ borderColor: s.color }}>
            <span className="aqi-dot" style={{ background: s.color }} />
            <b>{POLLUTANT_LABELS[s.pollutant]}</b> {num(s.value, 1)} мкг/м³
            <small>{s.name}</small>
          </div>
        ))}
        {aqi.missing.map((p) => (
          <div key={p} className="aqi-sub missing">
            <b>{POLLUTANT_LABELS[p]}</b> немає даних
          </div>
        ))}
      </div>
      {!aqi.complete && aqi.category && (
        <p className="aqi-warning">Неповний набір речовин: індекс розраховано без {aqi.missing.map((p) => POLLUTANT_LABELS[p]).join(', ')}</p>
      )}
    </div>
  );
}
