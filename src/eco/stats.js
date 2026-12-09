// Описова статистика та усереднення (чисті функції, без звернень до БД)

const finite = (arr) => arr.filter((v) => Number.isFinite(v));

// Добове середнє з контролем повноти: не менше 18 дійсних годин з 24 (75 %)
export function dailyMean(hourly, { minHours = 18 } = {}) {
  const valid = finite(hourly);
  if (valid.length < minHours) {
    return { value: null, n: valid.length, complete: false };
  }
  const sum = valid.reduce((acc, v) => acc + v, 0);
  return { value: sum / valid.length, n: valid.length, complete: true };
}

// Ковзні 8-годинні середні: series - значення послідовних годин (null - пропуск).
// Середнє, що закінчується на годині i, рахується, якщо в вікні є хоча б minValid значень з 8.
export function rolling8h(series, { minValid = 6 } = {}) {
  return series.map((_, i) => {
    if (i < 7) return null;
    const win = finite(series.slice(i - 7, i + 1));
    return win.length >= minValid ? win.reduce((a, v) => a + v, 0) / win.length : null;
  });
}

// Максимальне ковзне 8-годинне середнє за добу.
// series = 7 останніх годин попередньої доби + години цієї доби
export function maxDaily8h(series, opts) {
  const vals = finite(rolling8h(series, opts).slice(7));
  return vals.length ? Math.max(...vals) : null;
}

export function mean(values) {
  const v = finite(values);
  return v.length ? v.reduce((a, x) => a + x, 0) / v.length : null;
}

export function median(values) {
  const v = finite(values).sort((a, b) => a - b);
  if (!v.length) return null;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

// Перцентиль методом найближчого рангу: rank = ceil(p/100 * n).
// Для 365 добових значень P90.4 дає 330-те за зростанням, тобто 36-те найбільше значення.
export function percentile(values, p) {
  const v = finite(values).sort((a, b) => a - b);
  if (!v.length) return null;
  const rank = Math.max(1, Math.ceil((p / 100) * v.length));
  return v[rank - 1];
}

// k-те найбільше значення (1 - максимум)
export function kthLargest(values, k) {
  const v = finite(values).sort((a, b) => b - a);
  return v.length >= k ? v[k - 1] : null;
}

export function countAbove(values, threshold) {
  return finite(values).filter((v) => v > threshold).length;
}

// Річне середнє з контролем повноти (не менше 90 % дійсних годин року)
export function annualMean(hourly, hoursInYear, { minShare = 0.9 } = {}) {
  const valid = finite(hourly);
  const completeness = hoursInYear ? valid.length / hoursInYear : 0;
  return {
    value: valid.length ? valid.reduce((a, x) => a + x, 0) / valid.length : null,
    n: valid.length,
    completeness,
    complete: completeness >= minShare,
  };
}

// Набір показників для річного ряду (наприклад, добових середніх)
export function describe(values) {
  const v = finite(values);
  return {
    n: v.length,
    mean: mean(v),
    median: median(v),
    min: v.length ? Math.min(...v) : null,
    max: v.length ? Math.max(...v) : null,
    p90_4: percentile(v, 90.4),
    p98: percentile(v, 98),
  };
}

// SOMO35: сума за рік перевищень максимального добового 8-годинного середнього O3
// над 70 мкг/м3 (35 ppb). Якщо частина діб без даних, сума масштабується на повний рік.
export function somo35(dailyMax8h, { threshold = 70, daysInYear = 365 } = {}) {
  const v = finite(dailyMax8h);
  if (!v.length) return { value: null, days: 0, raw: null };
  const raw = v.reduce((acc, x) => acc + Math.max(0, x - threshold), 0);
  return { value: (raw * daysInYear) / v.length, days: v.length, raw };
}
