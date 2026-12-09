import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { POLLUTANT_LABELS, num, unitLabel } from '../utils/eco';

// Графік добових середніх з лінією ГДК с.д. (і граничної величини, якщо вона добова)
export default function DailyChart({ days, pollutant, gdkSd, dayLimit, unit }) {
  const data = days.map((d) => ({
    date: d.date.slice(5),
    mean: d.complete ? d.mean : null,
    max8h: d.max8h ?? null,
  }));
  const hasMax8 = data.some((d) => d.max8h !== null);
  return (
    <div className="chart-box">
      <ResponsiveContainer width="100%" height={320}>
        <LineChart data={data} margin={{ top: 10, right: 30, bottom: 5, left: 0 }}>
          <CartesianGrid stroke="#e3ebe6" />
          <XAxis dataKey="date" interval={30} tick={{ fontSize: 12 }} />
          <YAxis tick={{ fontSize: 12 }} domain={[0, (max) => Math.ceil(Math.max(max, (gdkSd || 0) * 1.05, (dayLimit || 0) * 1.05))]} />
          <Tooltip formatter={(v) => num(v, 3)} labelFormatter={(l) => `Дата: ${l}`} />
          <Legend />
          <Line type="monotone" dataKey="mean" name={`Добове середнє ${POLLUTANT_LABELS[pollutant]}, ${unitLabel(unit)}`}
            stroke="#2f7d5b" dot={false} strokeWidth={1.5} connectNulls={false} isAnimationActive={false} />
          {hasMax8 && (
            <Line type="monotone" dataKey="max8h" name="Макс. ковзне 8-год середнє" stroke="#8e6bbf" dot={false}
              strokeWidth={1} isAnimationActive={false} />
          )}
          {Number.isFinite(gdkSd) && (
            <ReferenceLine y={gdkSd} stroke="#c0392b" strokeDasharray="6 4" label={{ value: `ГДК с.д. = ${num(gdkSd)}`, position: 'insideTopRight', fill: '#c0392b', fontSize: 12 }} />
          )}
          {Number.isFinite(dayLimit) && (
            <ReferenceLine y={dayLimit} stroke="#e67e22" strokeDasharray="3 3" label={{ value: `гранична (доба) = ${num(dayLimit)}`, position: 'insideBottomRight', fill: '#e67e22', fontSize: 12 }} />
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
