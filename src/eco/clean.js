// Очищення сирих значень: приведення одиниць і позначка якості valid / suspect / invalid.
// Невалідні значення не видаляються, а позначаються, щоб можна було показати, скільки відкинуто і чому.
import { toStorageUnits } from './units.js';

export const POLLUTANTS = ['PM2.5', 'PM10', 'NO2', 'SO2', 'O3', 'CO'];

// Фізичні межі (в одиницях зберігання): вище - invalid
export const PHYSICAL_MAX = { 'PM2.5': 1000, PM10: 2000, NO2: 2000, SO2: 2000, O3: 1000, CO: 100 };

// Пороги сумнівних значень: можливі фізично, але нетипові для міської станції - suspect
export const SUSPECT_MAX = { 'PM2.5': 500, PM10: 800, NO2: 500, SO2: 600, O3: 400, CO: 30 };

export function classify(pollutant, value) {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return { quality: 'invalid', reason: 'не число' };
  }
  if (value < 0) return { quality: 'invalid', reason: "від'ємне значення" };
  if (value > PHYSICAL_MAX[pollutant]) return { quality: 'invalid', reason: 'вище фізичної межі' };
  if (value > SUSPECT_MAX[pollutant]) return { quality: 'suspect', reason: 'нетипово високе значення' };
  return { quality: 'valid', reason: null };
}

const round = (v, digits) => Math.round(v * 10 ** digits) / 10 ** digits;

// Одне сире значення -> запис для бази
export function cleanValue(pollutant, rawValue, rawUnit) {
  const { value, unit } = toStorageUnits(pollutant, rawValue, rawUnit);
  const digits = pollutant === 'CO' ? 3 : 1;
  const v = Number.isFinite(value) ? round(value, digits) : value;
  const { quality, reason } = classify(pollutant, v);
  return { pollutant, value: v, unit, raw_value: rawValue, raw_unit: rawUnit, quality, reason };
}

// Підсумок очищення за речовинами: скільки значень і чому відкинуто
export function cleaningSummary(measurements) {
  const out = {};
  for (const p of POLLUTANTS) out[p] = { total: 0, valid: 0, suspect: 0, invalid: 0, reasons: {} };
  for (const m of measurements) {
    for (const v of m.pollutants) {
      const s = out[v.pollutant];
      s.total += 1;
      s[v.quality] += 1;
      if (v.reason) s.reasons[v.reason] = (s.reasons[v.reason] || 0) + 1;
    }
  }
  return out;
}
