// Допоміжні функції для сторінок ЛР3

export const POLLUTANT_LABELS = { 'PM2.5': 'PM2.5', PM10: 'PM10', NO2: 'NO₂', SO2: 'SO₂', O3: 'O₃', CO: 'CO' };

export const unitLabel = (unit) => (unit || '').replace('м3', 'м³');

// число з комою як десятковим роздільником
export function num(value, digits = 2) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
  return Number(value).toLocaleString('uk-UA', { maximumFractionDigits: digits });
}

// округлення до n значущих цифр
export function sig(value, n = 3) {
  if (!Number.isFinite(value)) return '—';
  if (value === 0) return '0';
  return Number(value.toPrecision(n)).toLocaleString('uk-UA', { maximumFractionDigits: 10 });
}

// місцевий час для <input type="datetime-local"> -> ISO (UTC)
export const localInputToIso = (v) => (v ? new Date(v).toISOString() : null);

// колір тексту на кольоровій плашці
export function textOn(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = n >> 16;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#1d2b24' : '#ffffff';
}
