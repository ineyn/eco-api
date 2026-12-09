// Порівняння концентрацій з нормативами (чисті функції)

// Кратність перевищення K = C / ГДК
export function ratio(value, norm) {
  if (!Number.isFinite(value) || !Number.isFinite(norm) || norm <= 0) return null;
  return value / norm;
}

// Подія перевищення для колекції alerts (null, якщо K <= 1)
export function exceedance({ station_id, pollutant, period, time, value, norm, normType, unit, source }) {
  const K = ratio(value, norm);
  if (K === null || K <= 1) return null;
  return {
    station_id, pollutant, period, time, value, norm, norm_type: normType, unit,
    ratio: Math.round(K * 100) / 100, source,
  };
}

// Перевірка граничної величини з допустимою кількістю перевищень за рік
export function checkLimit(values, limit) {
  if (!limit) return null;
  const count = values.filter((v) => Number.isFinite(v) && v > limit.value).length;
  const allowed = limit.allowed_per_year;
  return {
    value: limit.value,
    unit: limit.unit,
    period: limit.period,
    exceedances: count,
    allowed,
    // якщо допустима кількість не задана (річна величина), рахується сам факт перевищення
    violated: allowed === null || allowed === undefined ? count > 0 : count > allowed,
    source: limit.source,
  };
}
