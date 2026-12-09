// Схема вхідних даних розрахунку варіанта В2 (Zod)
import { z } from 'zod';

const nonNeg = (label) => z.number({ error: `${label}: очікується число` }).finite().min(0, `${label}: значення не може бути від'ємним`);

export const ageGroupSchema = z.object({
  age_from: z.number().int().min(0, 'вік не може бути від\'ємним').max(120),
  age_to: z.number().int().min(0).max(120).nullable(),
  population: z.number().int().positive('чисельність населення має бути більшою за 0'),
  deaths: nonNeg('кількість смертей'),
  life_expectancy: z.number().positive('очікувана тривалість життя має бути більшою за 0').max(100),
}).refine((g) => g.age_to === null || g.age_to >= g.age_from, {
  message: 'age_to має бути не меншим за age_from', path: ['age_to'],
}).refine((g) => g.deaths <= g.population, {
  message: 'кількість смертей не може перевищувати чисельність населення', path: ['deaths'],
});

export const burdenInputSchema = z.object({
  station_id: z.string().trim().min(1).optional(),
  year: z.number().int().min(2000).max(2100).optional(),
  concentrations: z.object({
    pm25: nonNeg('pm25'),
    no2: nonNeg('no2'),
    o3_somo35: nonNeg('o3_somo35'),
    days_in_year: z.number().int().min(365).max(366).optional(),
  }),
  groups: z.array(ageGroupSchema).min(1, 'потрібна хоча б одна вікова група'),
});

// Помилки Zod -> перелік полів для відповіді 422
export function zodDetails(error) {
  return error.issues.map((i) => ({ field: i.path.join('.') || '(тіло запиту)', message: i.message }));
}
