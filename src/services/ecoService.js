// Обробка річного ряду станції: агрегації MongoDB + розрахунки чистими функціями з src/eco
import Measurement from '../models/Measurement.js';
import DailyStat from '../models/DailyStat.js';
import Alert from '../models/Alert.js';
import Station from '../models/Station.js';
import { TZ, yearBounds, hoursInYear, hoursInLocalDay } from '../eco/time.js';
import { POLLUTANTS } from '../eco/clean.js';
import { annualMean, describe, somo35, countAbove } from '../eco/stats.js';
import { exceedance, checkLimit } from '../eco/compare.js';
import { aqiUa, iza } from '../eco/indices.js';
import { gdkFor, limitsFor, loadNorm } from '../eco/norms/index.js';

const DAY_MIN_HOURS = 18;
const ROLLING = ['CO', 'O3'];
const round = (v, d = 2) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : null);
const digits = (p) => (p === 'CO' ? 3 : 2);

// лише дійсні значення речовин
const VALID_VALUES = [
  { $unwind: '$pollutants' },
  { $match: { 'pollutants.quality': 'valid' } },
];

const localDay = (field) => ({ $dateTrunc: { date: field, unit: 'day', timezone: TZ } });

export function getStations() {
  return Station.find().sort({ station_id: 1 }).lean();
}

export function getStation(station_id) {
  return Station.findOne({ station_id }).lean();
}

// Добові агрегати: середнє, мін., макс., кількість дійсних годин, повнота,
// для CO і O3 - максимальне ковзне 8-годинне середнє за добу
export async function computeDaily(station_id, year) {
  const { from, to } = yearBounds(year);

  const daily = await Measurement.aggregate([
    { $match: { station_id, measured_at: { $gte: from, $lt: to } } },
    ...VALID_VALUES,
    {
      $group: {
        _id: { day: localDay('$measured_at'), pollutant: '$pollutants.pollutant' },
        mean: { $avg: '$pollutants.value' },
        min: { $min: '$pollutants.value' },
        max: { $max: '$pollutants.value' },
        hours: { $sum: 1 },
        unit: { $first: '$pollutants.unit' },
      },
    },
    { $addFields: { complete: { $gte: ['$hours', DAY_MIN_HOURS] } } },
    { $sort: { '_id.day': 1 } },
  ]);

  // ковзне 8-годинне середнє: вікно [t - 7 год, t], не менше 6 значень з 8;
  // беруться також 7 останніх годин попереднього року
  const rolling = await Measurement.aggregate([
    { $match: { station_id, measured_at: { $gte: new Date(from.getTime() - 7 * 3600000), $lt: to } } },
    ...VALID_VALUES,
    { $match: { 'pollutants.pollutant': { $in: ROLLING } } },
    {
      $setWindowFields: {
        partitionBy: '$pollutants.pollutant',
        sortBy: { measured_at: 1 },
        output: {
          avg8: { $avg: '$pollutants.value', window: { range: [-7, 0], unit: 'hour' } },
          n8: { $sum: 1, window: { range: [-7, 0], unit: 'hour' } },
        },
      },
    },
    { $match: { n8: { $gte: 6 }, measured_at: { $gte: from } } },
    {
      $group: {
        _id: { day: localDay('$measured_at'), pollutant: '$pollutants.pollutant' },
        max8h: { $max: '$avg8' },
      },
    },
  ]);

  const max8 = new Map(rolling.map((r) => [`${r._id.pollutant}|${r._id.day.toISOString()}`, r.max8h]));
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });

  return daily.map((d) => {
    const p = d._id.pollutant;
    const date = fmt.format(d._id.day);
    const m8 = max8.get(`${p}|${d._id.day.toISOString()}`);
    return {
      station_id, year, date, day_start: d._id.day, pollutant: p, unit: d.unit,
      mean: round(d.mean, digits(p)), min: d.min, max: d.max, hours: d.hours,
      hours_in_day: hoursInLocalDay(date), complete: d.complete,
      max8h: ROLLING.includes(p) ? round(m8, digits(p)) : undefined,
    };
  });
}

// Перевищення ГДК м.р. (годинні значення) і ГДК с.д. (повні доби) -> колекція alerts
export async function computeAlerts(station_id, year, dailyDocs) {
  const { from, to } = yearBounds(year);
  const norms = Object.fromEntries(POLLUTANTS.map((p) => [p, gdkFor(p, `${year}-12-31`)]));

  const hourly = await Measurement.aggregate([
    { $match: { station_id, measured_at: { $gte: from, $lt: to } } },
    ...VALID_VALUES,
    {
      $match: {
        $or: POLLUTANTS.map((p) => ({ 'pollutants.pollutant': p, 'pollutants.value': { $gt: norms[p].mr } })),
      },
    },
    { $project: { _id: 0, measured_at: 1, pollutant: '$pollutants.pollutant', value: '$pollutants.value', unit: '$pollutants.unit' } },
  ]);

  const alerts = [];
  for (const h of hourly) {
    const n = norms[h.pollutant];
    const a = exceedance({
      station_id, pollutant: h.pollutant, period: 'hour', time: h.measured_at, value: h.value,
      norm: n.mr, normType: 'ГДК м.р.', unit: h.unit, source: n.source,
    });
    if (a) alerts.push({ ...a, year });
  }
  for (const d of dailyDocs.filter((x) => x.complete)) {
    const n = norms[d.pollutant];
    const a = exceedance({
      station_id, pollutant: d.pollutant, period: 'day', time: d.day_start, value: d.mean,
      norm: n.sd, normType: 'ГДК с.д.', unit: d.unit, source: n.source,
    });
    if (a) alerts.push({ ...a, year, date: d.date });
  }
  return alerts;
}

// Перерахунок добових агрегатів і перевищень за рік зі збереженням у daily_stats та alerts
export async function aggregateYear(station_id, year) {
  const daily = await computeDaily(station_id, year);
  await DailyStat.deleteMany({ station_id, year });
  if (daily.length) await DailyStat.insertMany(daily);

  const alerts = await computeAlerts(station_id, year, daily);
  await Alert.deleteMany({ station_id, year });
  if (alerts.length) await Alert.insertMany(alerts);

  return {
    daily_docs: daily.length,
    complete_days: daily.filter((d) => d.complete).length,
    alerts: alerts.length,
    alerts_hour: alerts.filter((a) => a.period === 'hour').length,
    alerts_day: alerts.filter((a) => a.period === 'day').length,
  };
}

// Підсумок очищення: скільки значень кожної речовини valid / suspect / invalid
async function cleaningSummary(station_id, from, to) {
  const rows = await Measurement.aggregate([
    { $match: { station_id, measured_at: { $gte: from, $lt: to } } },
    { $unwind: '$pollutants' },
    { $group: { _id: { p: '$pollutants.pollutant', q: '$pollutants.quality', r: '$pollutants.reason' }, n: { $sum: 1 } } },
  ]);
  const out = Object.fromEntries(POLLUTANTS.map((p) => [p, { total: 0, valid: 0, suspect: 0, invalid: 0, reasons: {} }]));
  for (const r of rows) {
    const s = out[r._id.p];
    if (!s) continue;
    s.total += r.n;
    s[r._id.q] += r.n;
    if (r._id.r) s.reasons[r._id.r] = (s.reasons[r._id.r] || 0) + r.n;
  }
  return out;
}

// Медіана і перцентилі добових середніх засобами MongoDB 7.0+ ($median, $percentile).
// У MongoDB ці оператори працюють лише методом 'approximate', тому точні значення
// для звіту рахуються в JavaScript (stats.percentile), а ці - для порівняння.
async function mongoPercentiles(station_id, year) {
  try {
    const rows = await DailyStat.aggregate([
      { $match: { station_id, year, complete: true } },
      {
        $group: {
          _id: '$pollutant',
          median: { $median: { input: '$mean', method: 'approximate' } },
          pct: { $percentile: { input: '$mean', p: [0.904, 0.98], method: 'approximate' } },
        },
      },
    ]);
    return Object.fromEntries(rows.map((r) => [r._id, { median: r.median, p90_4: r.pct[0], p98: r.pct[1] }]));
  } catch {
    return {}; // стара версія MongoDB без $percentile
  }
}

// Річні показники станції: середні з повнотою, статистика добових середніх,
// порівняння з ГДК і граничними величинами, ІЗА, SOMO35, розподіл індексу за наказом 590
export async function annualIndicators(station_id, year) {
  const { from, to } = yearBounds(year);
  const N = hoursInYear(year);
  const date = `${year}-12-31`;

  const hourly = await Measurement.aggregate([
    { $match: { station_id, measured_at: { $gte: from, $lt: to } } },
    ...VALID_VALUES,
    {
      $group: {
        _id: '$pollutants.pollutant',
        n: { $sum: 1 },
        unit: { $first: '$pollutants.unit' },
        values: { $push: '$pollutants.value' },
      },
    },
  ]);
  const byP = Object.fromEntries(hourly.map((h) => [h._id, h]));
  const daily = await DailyStat.find({ station_id, year }).sort({ date: 1 }).lean();
  const cleaning = await cleaningSummary(station_id, from, to);
  const mongoPct = await mongoPercentiles(station_id, year);

  const pollutants = POLLUTANTS.map((p) => {
    const values = byP[p]?.values ?? [];
    const gdk = gdkFor(p, date);
    const lim = limitsFor(p, date);
    const am = annualMean(values, N);
    const days = daily.filter((d) => d.pollutant === p && d.complete);
    const dayMeans = days.map((d) => d.mean);
    const d = describe(dayMeans);
    const max8 = ROLLING.includes(p) ? daily.filter((x) => x.pollutant === p).map((x) => x.max8h) : [];
    const dg = digits(p);
    return {
      pollutant: p,
      unit: byP[p]?.unit ?? (p === 'CO' ? 'мг/м3' : 'мкг/м3'),
      cleaning: cleaning[p],
      annual_mean: round(am.value, dg),
      valid_hours: am.n,
      completeness: round(am.completeness * 100, 1),
      complete: am.complete,
      hourly: {
        min: values.length ? Math.min(...values) : null,
        max: values.length ? Math.max(...values) : null,
      },
      daily: {
        complete_days: days.length,
        mean: round(d.mean, dg), median: round(d.median, dg), min: d.min, max: d.max,
        p90_4: d.p90_4, p98: d.p98,
        mongo: mongoPct[p]
          ? { median: round(mongoPct[p].median, dg), p90_4: round(mongoPct[p].p90_4, dg), p98: round(mongoPct[p].p98, dg) }
          : null,
      },
      gdk: {
        mr: gdk.mr, sd: gdk.sd, hazard_class: gdk.hazard_class, source: gdk.source,
        hours_over_mr: countAbove(values, gdk.mr),
        days_over_sd: countAbove(dayMeans, gdk.sd),
        annual_ratio: round(am.value / gdk.sd, 3),
      },
      limits: {
        hour: checkLimit(values, lim.hour),
        day: checkLimit(dayMeans, lim.day),
        '8h': checkLimit(max8, lim['8h']),
        year: lim.year ? { value: lim.year.value, violated: am.value > lim.year.value, source: lim.year.source } : null,
      },
      max8h: ROLLING.includes(p) ? round(Math.max(...max8.filter(Number.isFinite)), dg) : undefined,
    };
  });

  const o3max8 = daily.filter((x) => x.pollutant === 'O3' && Number.isFinite(x.max8h)).map((x) => x.max8h);
  const somo = somo35(o3max8, { daysInYear: Math.round(N / 24) });

  const izaRes = iza(pollutants.map((x) => ({
    pollutant: x.pollutant, mean: x.annual_mean, gdk_sd: x.gdk.sd, hazard_class: x.gdk.hazard_class,
  })));

  // погодинний індекс за наказом № 590: розподіл годин за категоріями
  const docs = await Measurement.find({ station_id, measured_at: { $gte: from, $lt: to } }, { pollutants: 1 }).lean();
  const aqiNorm = loadNorm('aqi-ua');
  const dist = Object.fromEntries(aqiNorm.categories.map((c) => [c.name, 0]));
  let incomplete = 0;
  for (const doc of docs) {
    const vals = Object.fromEntries(doc.pollutants.filter((v) => v.quality === 'valid').map((v) => [v.pollutant, v.value]));
    const r = aqiUa(vals, aqiNorm);
    if (r.category) dist[r.category.name] += 1;
    if (!r.complete) incomplete += 1;
  }

  return {
    station_id, year, timezone: TZ, hours_in_year: N, records: docs.length,
    pollutants,
    somo35: { value: round(somo.value, 1), days: somo.days, unit: 'мкг/м3·доба', threshold: 70 },
    iza: { value: round(izaRes.value, 2), level: izaRes.level, parts: izaRes.parts.map((x) => ({ ...x, ratio: round(x.ratio, 3), value: round(x.value, 3) })) },
    aqi_distribution: { categories: dist, incomplete_hours: incomplete, total_hours: docs.length },
  };
}

// Індекс якості повітря на момент часу (остання година з даними, не пізніше at)
export async function aqiAt(station_id, at) {
  const doc = await Measurement.findOne({ station_id, measured_at: { $lte: at } }).sort({ measured_at: -1 }).lean();
  if (!doc) return null;
  const vals = Object.fromEntries(doc.pollutants.filter((v) => v.quality === 'valid').map((v) => [v.pollutant, v.value]));
  return { measured_at: doc.measured_at, values: vals, ...aqiUa(vals) };
}

// Годинні значення за період (не більше 31 доби)
export async function hourlyValues(station_id, from, to, pollutant) {
  const docs = await Measurement.find({ station_id, measured_at: { $gte: from, $lt: to } }).sort({ measured_at: 1 }).lean();
  return docs.map((d) => ({
    measured_at: d.measured_at,
    values: d.pollutants
      .filter((v) => !pollutant || v.pollutant === pollutant)
      .map(({ pollutant: p, value, unit, quality, reason }) => ({ pollutant: p, value, unit, quality, reason })),
  }));
}

export function dailyValues(station_id, year, pollutant) {
  const filter = { station_id, year };
  if (pollutant) filter.pollutant = pollutant;
  return DailyStat.find(filter, { _id: 0, __v: 0 }).sort({ date: 1, pollutant: 1 }).lean();
}

export function alerts(station_id, { year, period, pollutant, limit = 100 }) {
  const filter = { station_id };
  if (year) filter.year = year;
  if (period) filter.period = period;
  if (pollutant) filter.pollutant = pollutant;
  return Promise.all([
    Alert.find(filter, { __v: 0 }).sort({ ratio: -1 }).limit(limit).lean(),
    Alert.countDocuments(filter),
  ]);
}
