import { describe, test, expect } from 'vitest';
import { ppbToUgm3, toStorageUnits, MOLAR_MASS } from '../../src/eco/units.js';
import { classify, cleanValue } from '../../src/eco/clean.js';
import { yearBounds, hoursInYear, hoursInLocalDay, localParts } from '../../src/eco/time.js';
import { generateYear } from '../../src/eco/generator.js';

describe('одиниці', () => {
  test('NO2: 100 ppb = 188,2 мкг/м3', () => {
    expect(ppbToUgm3(100, MOLAR_MASS.NO2)).toBeCloseTo(188.18, 2);
  });
  test('CO: ppm -> мг/м3', () => {
    expect(toStorageUnits('CO', 1, 'ppm').value).toBeCloseTo(1.1456, 4);
  });
  test('невідома комбінація одиниць - помилка', () => {
    expect(() => toStorageUnits('PM2.5', 1, 'ppb')).toThrow();
  });
});

describe('позначки якості', () => {
  test("від'ємне значення - invalid", () => {
    expect(classify('PM2.5', -1).quality).toBe('invalid');
  });
  test('вище фізичної межі - invalid', () => {
    expect(classify('PM10', 2600).quality).toBe('invalid');
  });
  test('нетипово високе - suspect', () => {
    expect(classify('PM2.5', 620).quality).toBe('suspect');
  });
  test('очищення зберігає сире значення і одиницю', () => {
    const r = cleanValue('NO2', 20, 'ppb');
    expect(r).toMatchObject({ value: 37.6, unit: 'мкг/м3', raw_value: 20, raw_unit: 'ppb', quality: 'valid' });
  });
});

describe('місцевий час Europe/Kyiv', () => {
  test('межі 2025 року: з 2024-12-31 22:00 UTC', () => {
    expect(yearBounds(2025).from.toISOString()).toBe('2024-12-31T22:00:00.000Z');
    expect(hoursInYear(2025)).toBe(8760);
  });
  test('доби переходу на літній і зимовий час мають 23 і 25 годин', () => {
    expect(hoursInLocalDay('2025-03-30')).toBe(23);
    expect(hoursInLocalDay('2025-10-26')).toBe(25);
    expect(hoursInLocalDay('2025-06-01')).toBe(24);
  });
  test('UTC 21:30 влітку - вже наступна місцева доба', () => {
    expect(localParts(new Date('2025-07-01T21:30:00Z')).date).toBe('2025-07-02');
  });
});

describe('генератор річного ряду', () => {
  const { hours, meta } = generateYear({ station_id: 'KYIV_001', year: 2025 });
  test('8760 годин року, пропуски 5-15 %', () => {
    expect(meta.total_hours).toBe(8760);
    for (const p of ['PM2.5', 'PM10', 'NO2', 'SO2', 'O3', 'CO']) {
      const n = hours.filter((h) => h.values[p]).length;
      const missing = 1 - n / 8760;
      expect(missing).toBeGreaterThanOrEqual(0.05);
      expect(missing).toBeLessThanOrEqual(0.15);
    }
  });
  test('3-5 епізодів і некоректні значення', () => {
    expect(meta.episodes.length).toBeGreaterThanOrEqual(3);
    expect(meta.episodes.length).toBeLessThanOrEqual(5);
    expect(meta.injected.filter((x) => x.kind === 'invalid').length).toBeGreaterThan(0);
  });
  test('генератор детермінований', () => {
    const again = generateYear({ station_id: 'KYIV_001', year: 2025 });
    expect(again.hours[100]).toEqual(hours[100]);
  });
});
