// Перевірка вхідних даних схемою Zod до виклику контролера.
// Помилка -> 422 з переліком полів, які не пройшли перевірку.
import { zodDetails } from '../eco/burden89/schema.js';

export function validate(schema, where = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[where] ?? {});
    if (!result.success) {
      return res.status(422).json({
        success: false,
        error: 'Помилка валідації вхідних даних',
        details: zodDetails(result.error),
      });
    }
    req.valid = { ...(req.valid || {}), [where]: result.data };
    next();
  };
}
