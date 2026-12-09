// Робота з місцевим часом Europe/Kyiv: момент вимірювання зберігається в UTC,
// а межі доби і року визначаються за місцевим часом (з переходом на літній час).

export const TZ = 'Europe/Kyiv';

const fmtCache = new Map();
function formatter(tz) {
  if (!fmtCache.has(tz)) {
    fmtCache.set(tz, new Intl.DateTimeFormat('en-CA', {
      timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }));
  }
  return fmtCache.get(tz);
}

// Складові місцевого часу для моменту UTC
export function localParts(date, tz = TZ) {
  const parts = Object.fromEntries(formatter(tz).formatToParts(date).map((p) => [p.type, p.value]));
  return {
    year: Number(parts.year), month: Number(parts.month), day: Number(parts.day),
    hour: Number(parts.hour), minute: Number(parts.minute),
    date: `${parts.year}-${parts.month}-${parts.day}`,
  };
}

// Зміщення часового поясу відносно UTC у хвилинах для моменту date
export function offsetMinutes(date, tz = TZ) {
  const p = localParts(date, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  return Math.round((asUtc - Math.floor(date.getTime() / 60000) * 60000) / 60000);
}

// Момент UTC, що відповідає місцевому часу y-m-d h:00 у поясі tz
export function zonedToUtc(year, month, day, hour = 0, tz = TZ) {
  const guess = Date.UTC(year, month - 1, day, hour);
  let ts = guess - offsetMinutes(new Date(guess), tz) * 60000;
  ts = guess - offsetMinutes(new Date(ts), tz) * 60000; // уточнення поблизу переходу
  return new Date(ts);
}

// Межі місцевого календарного року [from, to) в UTC
export function yearBounds(year, tz = TZ) {
  return { from: zonedToUtc(year, 1, 1, 0, tz), to: zonedToUtc(year + 1, 1, 1, 0, tz) };
}

// Кількість годин у місцевій добі (23, 24 або 25)
export function hoursInLocalDay(dateStr, tz = TZ) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const start = zonedToUtc(y, m, d, 0, tz);
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  const end = zonedToUtc(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate(), 0, tz);
  return Math.round((end - start) / 3600000);
}

// Кількість годин у місцевому році (8760 або 8784)
export function hoursInYear(year, tz = TZ) {
  const { from, to } = yearBounds(year, tz);
  return Math.round((to - from) / 3600000);
}

// Порядковий номер доби в році (1..366)
export function dayOfYear(p) {
  return Math.floor((Date.UTC(p.year, p.month - 1, p.day) - Date.UTC(p.year, 0, 1)) / 86400000) + 1;
}
