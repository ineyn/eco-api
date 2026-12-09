import { describe, test, expect } from 'vitest';
import { subIndex, aqiUa, iza } from '../../src/eco/indices.js';
import { ratio, exceedance, checkLimit } from '../../src/eco/compare.js';
import { gdkFor, limitsFor, pickValid } from '../../src/eco/norms/index.js';

describe('індекс якості повітря за наказом № 590', () => {
  test('категорії PM2.5 на межах діапазонів', () => {
    expect(subIndex('PM2.5', 10).name).toBe('Добрий');
    expect(subIndex('PM2.5', 11).name).toBe('Допустимий');
    expect(subIndex('PM2.5', 25).name).toBe('Задовільний');
    expect(subIndex('PM2.5', 50).name).toBe('Незадовільний');
    expect(subIndex('PM2.5', 76).name).toBe('Дуже поганий');
  });
  test('загальна категорія - найгірша з речовин', () => {
    const r = aqiUa({ 'PM2.5': 4, PM10: 10, O3: 131, NO2: 20, SO2: 5 });
    expect(r.category.name).toBe('Незадовільний');
    expect(r.dominant).toBe('O3');
    expect(r.complete).toBe(true);
  });
  test('не всі речовини виміряні - результат неповний', () => {
    const r = aqiUa({ 'PM2.5': 22, NO2: 30 });
    expect(r.complete).toBe(false);
    expect(r.missing).toEqual(['PM10', 'O3', 'SO2']);
    expect(r.category.name).toBe('Задовільний');
  });
  test('CO до індексу не входить, без даних - категорії немає', () => {
    expect(aqiUa({ CO: 50 }).category).toBeNull();
  });
});

describe('ІЗА', () => {
  test('сума (C/ГДКсд)^k з урахуванням класу небезпечності', () => {
    const r = iza([
      { pollutant: 'NO2', mean: 40, gdk_sd: 40, hazard_class: 3 },
      { pollutant: 'O3', mean: 60, gdk_sd: 30, hazard_class: 1 },
    ]);
    expect(r.value).toBeCloseTo(1 + 2 ** 1.7, 6);
    expect(r.level).toBe('низький');
  });
});

describe('порівняння з нормативами', () => {
  test('кратність K = C / ГДК', () => {
    expect(ratio(60, 40)).toBe(1.5);
    expect(ratio(10, 0)).toBeNull();
  });
  test('подія в alerts лише при K > 1', () => {
    expect(exceedance({ value: 40, norm: 40 })).toBeNull();
    expect(exceedance({ value: 50, norm: 40, pollutant: 'NO2' }).ratio).toBe(1.25);
  });
  test('гранична величина з допустимою кількістю перевищень', () => {
    const r = checkLimit(Array(36).fill(51), { value: 50, allowed_per_year: 35, unit: 'ug/m3', period: 'day' });
    expect(r.exceedances).toBe(36);
    expect(r.violated).toBe(true);
  });
  test('ГДК з довідника в одиницях зберігання', () => {
    expect(gdkFor('NO2').mr).toBe(200);
    expect(gdkFor('NO2').sd).toBe(40);
    expect(gdkFor('CO').sd).toBe(3);
    expect(limitsFor('PM10').day.allowed_per_year).toBe(35);
  });
  test('valid_from: береться запис, чинний на дату', () => {
    const recs = [{ v: 1, valid_from: '2020-01-01' }, { v: 2, valid_from: '2026-01-01' }];
    expect(pickValid(recs, '2025-06-01').v).toBe(1);
    expect(pickValid(recs, '2026-03-01').v).toBe(2);
    expect(pickValid(recs, '2019-01-01')).toBeNull();
  });
});
