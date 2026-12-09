// Перерахунок добових агрегатів (daily_stats) і перевищень (alerts) для станції за рік
// Запуск: npm run aggregate -- --station KYIV_001 --year 2025
import '../src/config/env.js';
import mongoose from 'mongoose';
import { aggregateYear } from '../src/services/ecoService.js';
import { parseArgs } from './args.js';

const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/ecological_monitoring';

const { station, year } = parseArgs();
await mongoose.connect(MONGO_URI);
try {
  const r = await aggregateYear(station, year);
  console.log(`daily_stats: ${r.daily_docs} документів (повних діб ${r.complete_days}); alerts: ${r.alerts}`);
} finally {
  await mongoose.disconnect();
}
