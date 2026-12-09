// Завантаження довідників нормативів з src/eco/norms/*.json.
// Кожен запис має source (документ і пункт) та valid_from (дата початку дії).
import { readFileSync } from 'node:fs';

const cache = new Map();

export const NORM_NAMES = ['gdk', 'limits-827', 'aqi-ua', 'burden-89', 'demography-kyiv', 'iza'];

export function loadNorm(name) {
  if (!NORM_NAMES.includes(name)) return null;
  if (!cache.has(name)) {
    const text = readFileSync(new URL(`./${name}.json`, import.meta.url), 'utf8');
    cache.set(name, JSON.parse(text));
  }
  return cache.get(name);
}

// Вибір запису, чинного на дату: з кількох записів для однієї речовини
// береться той, у якого valid_from найпізніший, але не пізніше за дату розрахунку
export function pickValid(records, date = new Date()) {
  const d = typeof date === 'string' ? date : date.toISOString().slice(0, 10);
  return records
    .filter((r) => !r.valid_from || r.valid_from <= d)
    .sort((a, b) => (a.valid_from < b.valid_from ? 1 : -1))[0] ?? null;
}

// ГДК речовини в одиницях зберігання: мкг/м3, для CO - мг/м3
export function gdkFor(pollutant, date) {
  const gdk = loadNorm('gdk');
  const rec = pickValid(gdk.records.filter((r) => r.pollutant === pollutant), date);
  if (!rec) return null;
  const k = pollutant === 'CO' ? 1 : 1000;
  return { ...rec, mr: rec.gdk_mr * k, sd: rec.gdk_sd * k, unit: pollutant === 'CO' ? 'мг/м3' : 'мкг/м3' };
}

export function limitsFor(pollutant, date) {
  const lim = loadNorm('limits-827');
  const periods = ['hour', 'day', '8h', 'year'];
  const out = {};
  for (const period of periods) {
    const rec = pickValid(lim.records.filter((r) => r.pollutant === pollutant && r.period === period), date);
    if (rec) out[period] = rec;
  }
  return out;
}
