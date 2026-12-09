import { describe, test, expect } from 'vitest';
import {
  betaFromRR, relativeRisk, paf, lifeExpectancyAt, groupsFromDemography, burdenForPollutant, calculateBurden,
} from '../../src/eco/burden89/burden.js';
import { loadNorm } from '../../src/eco/norms/index.js';

// перевірка з точністю до трьох значущих цифр
const sig3 = (actual, expected) => {
  expect(Number(actual.toPrecision(3))).toBe(Number(expected.toPrecision(3)));
};

const norm = loadNorm('burden-89');
const demo = loadNorm('demography-kyiv');
const groups = groupsFromDemography(demo);
const rec = (p) => norm.records.find((r) => r.pollutant === p);

describe('В2: ручний розрахунок для PM2.5 (м. Київ, KYIV_001, 2025 рік)', () => {
  // Вхідні дані: річна середня PM2.5 = 18,85 мкг/м3 (частина А), C0 = 0,
  // RR = 1,062 (1,040-1,083) на 10 мкг/м3, природні смерті 36130,1 осіб, сума смертей * ТЖ = 418308,2
  // Проміжні значення пораховано вручну (Excel), див. README
  const r = burdenForPollutant(rec('PM2.5'), { pm25: 18.85, no2: 0, o3_somo35: 0 }, groups);

  test('вхідні агрегати вікових груп', () => {
    expect(r.population).toBe(2910994);
    expect(r.base_deaths).toBeCloseTo(36130.1, 1);
    const de = groups.reduce((a, g) => a + g.deaths * g.life_expectancy, 0);
    expect(de).toBeCloseTo(418308.2, 1);
  });

  test('beta, RR, ПАФ', () => {
    sig3(r.beta.central, 0.006015);
    sig3(r.rr.central, 1.1201);
    sig3(r.paf.central, 0.10720);
    sig3(r.rr.low, 1.0767);
    sig3(r.paf.low, 0.071264);
    sig3(r.rr.high, 1.1622);
    sig3(r.paf.high, 0.13955);
  });

  test('передчасні смерті і ВРПЖ', () => {
    sig3(r.deaths.central, 3873.1);
    sig3(r.deaths.low, 2574.8);
    sig3(r.deaths.high, 5042.0);
    sig3(r.ypll.central, 44842);
    sig3(r.ypll.low, 29810);
    sig3(r.ypll.high, 58375);
  });
});

describe('В2: формули і граничні випадки', () => {
  test('beta = ln(RR)/10, приклад з табл. 2 наказу: NO2 30 мкг/м3, поріг 20', () => {
    // у прикладі наказу beta округлено до 0,0055; за формулою п. 13 ln(1,055)/10 = 0,005354
    expect(betaFromRR(1.055)).toBeCloseTo(0.005354, 6);
    expect(relativeRisk(0.0055, 30, 20)).toBeCloseTo(1.0565, 4);
    expect(paf(relativeRisk(0.0055, 30, 20))).toBeCloseTo(0.05347, 4);
  });

  test('концентрація нижче порогу C0 - RR = 1, ПАФ = 0, смертей 0', () => {
    const r = burdenForPollutant(rec('NO2'), { pm25: 0, no2: 15, o3_somo35: 0 }, groups);
    expect(r.rr.central).toBe(1);
    expect(r.paf.central).toBe(0);
    expect(r.deaths.high).toBe(0);
  });

  test('NO2 рахується лише для віку 30+', () => {
    const r = burdenForPollutant(rec('NO2'), { pm25: 0, no2: 30, o3_somo35: 0 }, groups);
    expect(r.min_age).toBe(30);
    expect(r.population).toBe(groups.filter((g) => g.age_from >= 30).reduce((a, g) => a + g.population, 0));
  });

  test('O3: показник SOMO35/365, нульовий SOMO35 - без ефекту', () => {
    const zero = burdenForPollutant(rec('O3'), { pm25: 0, no2: 0, o3_somo35: 0 }, groups);
    expect(zero.deaths.central).toBe(0);
    const r = burdenForPollutant(rec('O3'), { pm25: 0, no2: 0, o3_somo35: 3650 }, groups);
    expect(r.c).toBeCloseTo(10, 6);
    expect(r.rr.central).toBeCloseTo(1.0029, 6);
  });

  test('нульова кількість смертей - нульовий результат', () => {
    const g = [{ age_from: 0, age_to: null, population: 1000, deaths: 0, life_expectancy: 70 }];
    const r = burdenForPollutant(rec('PM2.5'), { pm25: 20 }, g);
    expect(r.deaths.central).toBe(0);
    expect(r.ypll.central).toBe(0);
  });

  test('інтервал: нижня оцінка < центральна < верхня', () => {
    const { results } = calculateBurden({ concentrations: { pm25: 18.85, no2: 35.9, o3_somo35: 3000 }, groups }, norm);
    for (const x of results) {
      expect(x.deaths.low).toBeLessThan(x.deaths.central);
      expect(x.deaths.central).toBeLessThan(x.deaths.high);
    }
  });

  test('таблиця тривалості життя: інтерполяція між вузлами', () => {
    expect(lifeExpectancyAt(30, demo.life_table)).toBe(41.07);
    expect(lifeExpectancyAt(32.5, demo.life_table)).toBeCloseTo(38.79, 2);
    expect(lifeExpectancyAt(95, demo.life_table)).toBe(4.41);
  });

  test('паспорт містить метод, вхідні дані, коефіцієнти і версію довідника', () => {
    const { passport } = calculateBurden({ concentrations: { pm25: 18.85, no2: 35.9, o3_somo35: 3000 }, groups }, norm);
    expect(passport.method).toContain('№ 89');
    expect(passport.inputs.pm25_annual_ugm3).toBe(18.85);
    expect(passport.coefficients['PM2.5'].rr_per_10).toBe(1.062);
    expect(passport.norms_version).toBe('2022-01-17');
  });
});
