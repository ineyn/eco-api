// Перерахунок одиниць концентрацій (чисті функції)

// молярний об'єм газу при 25 °C і 101,325 кПа, л/моль
export const MOLAR_VOLUME = 24.45;

// молярні маси, г/моль
export const MOLAR_MASS = { NO2: 46.01, SO2: 64.07, O3: 48.0, CO: 28.01 };

// одиниці зберігання в базі
export const STORAGE_UNIT = {
  'PM2.5': 'мкг/м3', PM10: 'мкг/м3', NO2: 'мкг/м3', SO2: 'мкг/м3', O3: 'мкг/м3', CO: 'мг/м3',
};

// C(мкг/м3) = C(ppb) * M / 24,45
export function ppbToUgm3(ppb, M) {
  return (ppb * M) / MOLAR_VOLUME;
}

// C(мг/м3) = C(ppm) * M / 24,45 (та сама формула, на три порядки більші одиниці)
export function ppmToMgm3(ppm, M) {
  return (ppm * M) / MOLAR_VOLUME;
}

export function ugm3ToPpb(ug, M) {
  return (ug * MOLAR_VOLUME) / M;
}

// Приведення значення до одиниць зберігання.
// Повертає { value, unit } або кидає помилку для невідомої комбінації.
export function toStorageUnits(pollutant, value, unit) {
  const target = STORAGE_UNIT[pollutant];
  if (!target) throw new Error(`Невідома речовина: ${pollutant}`);
  if (unit === target) return { value, unit: target };

  const M = MOLAR_MASS[pollutant];
  if (target === 'мкг/м3') {
    if (unit === 'ppb' && M) return { value: ppbToUgm3(value, M), unit: target };
    if (unit === 'мг/м3') return { value: value * 1000, unit: target };
  }
  if (target === 'мг/м3') {
    if (unit === 'ppm' && M) return { value: ppmToMgm3(value, M), unit: target };
    if (unit === 'ppb' && M) return { value: ppbToUgm3(value, M) / 1000, unit: target };
    if (unit === 'мкг/м3') return { value: value / 1000, unit: target };
  }
  throw new Error(`Не можна перерахувати ${pollutant} з ${unit} у ${target}`);
}
