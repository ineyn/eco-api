// Індекс якості повітря за наказом № 590 та індекс забруднення атмосфери (ІЗА)
import { loadNorm } from './norms/index.js';

// Категорія для однієї речовини: значення округлюється до цілого і порівнюється
// з верхніми межами категорій 1-5; вище останньої межі - категорія 6
export function subIndex(pollutant, value, aqi = loadNorm('aqi-ua')) {
  const bounds = aqi.upper_bounds[pollutant];
  if (!bounds || !Number.isFinite(value) || value < 0) return null;
  const v = Math.round(value);
  let i = bounds.findIndex((b) => v <= b);
  if (i === -1) i = bounds.length;
  return { pollutant, value, ...aqi.categories[i] };
}

// Загальний індекс години: найгірша категорія серед виміряних речовин.
// values - { 'PM2.5': 12.3, NO2: 40, ... }; відсутні речовини роблять результат неповним.
export function aqiUa(values, aqi = loadNorm('aqi-ua')) {
  const sub = [];
  const missing = [];
  for (const p of aqi.pollutants) {
    const s = subIndex(p, values?.[p], aqi);
    if (s) sub.push(s);
    else missing.push(p);
  }
  if (!sub.length) return { category: null, sub, missing, complete: false, dominant: null };
  const worst = sub.reduce((a, b) => (b.level > a.level ? b : a));
  return {
    category: { level: worst.level, name: worst.name, color: worst.color },
    dominant: worst.pollutant,
    sub,
    missing,
    complete: missing.length === 0,
  };
}

// ІЗА = сума (Ci / ГДКсд,i)^ki, ki залежить від класу небезпечності.
// items - [{ pollutant, mean, gdk_sd, hazard_class }] у однакових одиницях
export function iza(items, izaNorm = loadNorm('iza')) {
  const parts = items
    .filter((it) => Number.isFinite(it.mean) && it.gdk_sd > 0)
    .map((it) => {
      const k = izaNorm.k_by_class[String(it.hazard_class)];
      const ratio = it.mean / it.gdk_sd;
      return { pollutant: it.pollutant, ratio, k, value: ratio ** k };
    });
  const total = parts.reduce((a, p) => a + p.value, 0);
  const level = izaNorm.levels.find((l) => l.max === null || total < l.max).name;
  return { value: total, level, parts };
}
