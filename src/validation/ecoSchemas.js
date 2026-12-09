// Схеми query-параметрів endpoint'ів станції (Zod)
import { z } from 'zod';

const POLLUTANTS = ['PM2.5', 'PM10', 'NO2', 'SO2', 'O3', 'CO'];

const year = z.coerce.number({ error: 'year: очікується число' }).int('year: очікується ціле число')
  .min(2000, 'year: не раніше 2000').max(2100, 'year: не пізніше 2100');
const isoDate = (name) => z.coerce.date({ error: `${name}: очікується дата у форматі ISO 8601` });
const pollutant = z.enum(POLLUTANTS, { error: `pollutant: одна з ${POLLUTANTS.join(', ')}` });

export const statsQuerySchema = z.object({
  period: z.enum(['hour', 'day', 'year'], { error: 'period: hour, day або year' }),
  year: year.optional(),
  from: isoDate('from').optional(),
  to: isoDate('to').optional(),
  pollutant: pollutant.optional(),
}).superRefine((q, ctx) => {
  if (q.period === 'hour') {
    if (!q.from || !q.to) ctx.addIssue({ code: 'custom', path: ['from'], message: 'для period=hour потрібні from і to' });
    else if (q.to <= q.from) ctx.addIssue({ code: 'custom', path: ['to'], message: 'to має бути пізніше за from' });
    else if (q.to - q.from > 31 * 24 * 3600000) ctx.addIssue({ code: 'custom', path: ['to'], message: 'період не більше 31 доби' });
  } else if (!q.year) {
    ctx.addIssue({ code: 'custom', path: ['year'], message: `для period=${q.period} потрібен year` });
  }
});

export const yearQuerySchema = z.object({ year });

export const aqiQuerySchema = z.object({ at: isoDate('at') });

export const alertsQuerySchema = z.object({
  year: year.optional(),
  period: z.enum(['hour', 'day', '8h']).optional(),
  pollutant: pollutant.optional(),
  limit: z.coerce.number().int().min(1).max(1000).default(100),
});

export const burdenDefaultsQuerySchema = z.object({
  station_id: z.string().trim().min(1, "station_id: обов'язковий параметр"),
  year,
});
