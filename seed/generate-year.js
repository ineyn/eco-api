// Генерація річного ряду годинних вимірювань для станції, очищення і запис у MongoDB.
// Запуск: npm run seed:year -- --station KYIV_001 --year 2025
import '../src/config/env.js';
import mongoose from 'mongoose';
import Station from '../src/models/Station.js';
import Measurement from '../src/models/Measurement.js';
import { generateYear } from '../src/eco/generator.js';
import { cleanValue, cleaningSummary, POLLUTANTS } from '../src/eco/clean.js';
import { yearBounds } from '../src/eco/time.js';
import { aggregateYear } from '../src/services/ecoService.js';
import { parseArgs } from './args.js';

const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/ecological_monitoring';

// параметри відомих станцій (population - Держстат, на 01.01.2022)
const STATIONS = {
  KYIV_001: {
    name: 'Київ, центр', city: 'Київ', latitude: 50.4501, longitude: 30.5234,
    population: 2910994, settlement_type: 'city',
  },
};

async function main() {
  const { station, year } = parseArgs();
  await mongoose.connect(MONGO_URI);

  const info = STATIONS[station] || { name: station, city: 'Київ', population: 2910994, settlement_type: 'city' };
  await Station.updateOne({ station_id: station }, { $set: { station_id: station, ...info } }, { upsert: true });

  const { hours, meta } = generateYear({ station_id: station, year });
  const docs = hours.map((h) => ({
    station_id: station,
    measured_at: h.measured_at,
    source: 'generator',
    pollutants: Object.entries(h.values).map(([p, r]) => cleanValue(p, r.value, r.unit)),
  }));

  const { from, to } = yearBounds(year);
  await Measurement.deleteMany({ station_id: station, measured_at: { $gte: from, $lt: to } });
  for (let i = 0; i < docs.length; i += 1000) {
    await Measurement.insertMany(docs.slice(i, i + 1000), { ordered: false });
  }

  console.log(`Станція ${station}, ${year} рік: годин у році ${meta.total_hours}, записів ${meta.records}, без даних ${meta.offline_hours} год`);
  console.log('Епізоди пікових концентрацій:');
  for (const e of meta.episodes) console.log(`  ${e.start_time.toISOString().slice(0, 16)} UTC, ${e.length} год - ${e.type}`);

  const summary = cleaningSummary(docs);
  console.log('Очищення (кількість значень за речовинами):');
  console.table(Object.fromEntries(POLLUTANTS.map((p) => {
    const s = summary[p];
    return [p, {
      'усього': s.total, valid: s.valid, suspect: s.suspect, invalid: s.invalid,
      'пропуски, %': (((meta.total_hours - s.total) / meta.total_hours) * 100).toFixed(1),
      'причини': Object.entries(s.reasons).map(([r, n]) => `${r}: ${n}`).join('; '),
    }];
  })));

  const agg = await aggregateYear(station, year);
  console.log(`daily_stats: ${agg.daily_docs} документів (повних діб ${agg.complete_days}); alerts: ${agg.alerts} (годинних ${agg.alerts_hour}, добових ${agg.alerts_day})`);
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error('Помилка генерації:', err.message);
  await mongoose.disconnect();
  process.exit(1);
});
