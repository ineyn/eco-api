import { describe, test, expect } from 'vitest';
import { dailyMean, rolling8h, maxDaily8h, percentile, kthLargest, describe as describeStats, annualMean, somo35, median } from '../../src/eco/stats.js';

describe('добове середнє з контролем повноти', () => {
  test('24 години - повна доба', () => {
    const r = dailyMean(Array.from({ length: 24 }, (_, i) => i));
    expect(r).toEqual({ value: 11.5, n: 24, complete: true });
  });
  test('12 годин з 24 - неповна доба, середнє не рахується', () => {
    const hours = [...Array(12).fill(10), ...Array(12).fill(null)];
    expect(dailyMean(hours)).toEqual({ value: null, n: 12, complete: false });
  });
  test('рівно 18 дійсних годин - доба повна', () => {
    const hours = [...Array(18).fill(5), ...Array(6).fill(NaN)];
    expect(dailyMean(hours).complete).toBe(true);
  });
  test('доба переходу на зимовий час (25 годин) рахується за всіма годинами', () => {
    const r = dailyMean(Array(25).fill(2));
    expect(r.n).toBe(25);
  });
});

describe('ковзне 8-годинне середнє', () => {
  test('вікно з 8 годин', () => {
    const series = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    const r = rolling8h(series);
    expect(r[7]).toBe(4.5);
    expect(r[8]).toBe(5.5);
  });
  test('менше 6 значень у вікні - не рахується', () => {
    const series = [1, null, null, null, 5, 6, 7, 8];
    expect(rolling8h(series)[7]).toBeNull();
  });
  test('максимум за добу', () => {
    const prev = Array(7).fill(0);
    const day = Array.from({ length: 24 }, (_, i) => (i >= 10 && i < 18 ? 100 : 0));
    expect(maxDaily8h([...prev, ...day])).toBe(100);
  });
});

describe('перцентилі та описова статистика', () => {
  const year = Array.from({ length: 365 }, (_, i) => i + 1); // 1..365
  test('P90.4 з 365 добових значень = 36-те найбільше', () => {
    expect(percentile(year, 90.4)).toBe(kthLargest(year, 36));
    expect(percentile(year, 90.4)).toBe(330);
  });
  test('P98 = 8-ме найбільше', () => {
    expect(percentile(year, 98)).toBe(358);
  });
  test('медіана парної і непарної кількості', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
  });
  test('describe пропускає null і NaN', () => {
    const d = describeStats([1, null, 3, NaN, 5]);
    expect(d).toMatchObject({ n: 3, mean: 3, median: 3, min: 1, max: 5 });
  });
  test('річне середнє: повнота 90 %', () => {
    expect(annualMean(Array(7900).fill(1), 8760).complete).toBe(true);
    expect(annualMean(Array(7800).fill(1), 8760).complete).toBe(false);
  });
});

describe('SOMO35', () => {
  test('сума перевищень над 70 мкг/м3', () => {
    const r = somo35([60, 80, 100], { daysInYear: 3 });
    expect(r.value).toBe(40);
  });
  test('пропущені доби: масштабування на рік', () => {
    const r = somo35([80, 80], { daysInYear: 4 });
    expect(r.raw).toBe(20);
    expect(r.value).toBe(40);
  });
});
