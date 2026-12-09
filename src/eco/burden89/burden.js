// Варіант В2. Тягар хвороб від PM2.5, NO2 і O3 за наказом МОЗ від 17.01.2022 № 89.
// Чисті функції: не залежать від Express і MongoDB.
import Decimal from 'decimal.js';

// п. 13: beta = ln(RR) / ОК, де ОК - одиниця концентрації, для якої задано RR (10 мкг/м3)
export function betaFromRR(rr, unit = 10) {
  if (!(rr > 0)) throw new Error('RR має бути додатним');
  return Math.log(rr) / unit;
}

// п. 10: RR(C) = exp[beta * (C - C0)]; нижче порогу C0 ефекту немає (RR = 1)
export function relativeRisk(beta, c, c0 = 0) {
  return Math.exp(beta * Math.max(0, c - c0));
}

// п. 15: ПАФ = (RR - 1) / RR
export function paf(rr) {
  return (rr - 1) / rr;
}

// Лінійна інтерполяція таблиці очікуваної тривалості життя: [{ age, ex }]
export function lifeExpectancyAt(age, table) {
  const t = [...table].sort((a, b) => a.age - b.age);
  if (age <= t[0].age) return t[0].ex;
  for (let i = 1; i < t.length; i += 1) {
    if (age <= t[i].age) {
      const a = t[i - 1];
      const b = t[i];
      return a.ex + ((age - a.age) / (b.age - a.age)) * (b.ex - a.ex);
    }
  }
  return t[t.length - 1].ex;
}

// Вікові групи з довідника демографії -> вхідні дані розрахунку:
// природні смерті = смерті від усіх причин * частка природних причин,
// ТЖ - очікувана тривалість життя в середині вікової групи
export function groupsFromDemography(demo) {
  const share = demo.deaths_natural_A00_R99 / demo.deaths_total_2021;
  return demo.age_groups.map((g) => {
    const mid = g.age_to === null ? demo.open_group_mid_age : (g.age_from + g.age_to + 1) / 2;
    return {
      age_from: g.age_from,
      age_to: g.age_to,
      population: g.population,
      deaths: Math.round(g.deaths_all_causes * share * 10) / 10,
      life_expectancy: Math.round(lifeExpectancyAt(mid, demo.life_table) * 100) / 100,
    };
  });
}

// Показник експозиції для речовини (C - C0 або SOMO35 / 365)
export function exposure(rec, conc) {
  if (rec.pollutant === 'PM2.5') return { c: conc.pm25, c0: rec.c0, label: 'C' };
  if (rec.pollutant === 'NO2') return { c: conc.no2, c0: rec.c0, label: 'C' };
  if (rec.pollutant === 'O3') {
    const days = conc.days_in_year || 365;
    return { c: conc.o3_somo35 / days, c0: 0, label: 'SOMO35/365' };
  }
  throw new Error(`Невідома речовина: ${rec.pollutant}`);
}

const sum = (arr) => arr.reduce((acc, x) => acc.plus(x), new Decimal(0));

// Розрахунок для однієї речовини і одного значення RR
function estimate(rr10, unit, exp, groups) {
  const beta = betaFromRR(rr10, unit);
  const rr = relativeRisk(beta, exp.c, exp.c0);
  const f = paf(rr);
  // п. 17: ПС = сума ЗКС(в) * ПАФ * Нас(в) = сума ПАФ * смерті(в)
  const deaths = sum(groups.map((g) => new Decimal(f).mul(g.deaths)));
  // п. 18: ВРПЖ = сума ПС(в) * ТЖ(в)
  const ypll = sum(groups.map((g) => new Decimal(f).mul(g.deaths).mul(g.life_expectancy)));
  return { beta, rr, paf: f, deaths: deaths.toNumber(), ypll: ypll.toNumber() };
}

export function burdenForPollutant(rec, conc, groups, unit = 10) {
  const exp = exposure(rec, conc);
  const used = groups.filter((g) => g.age_from >= (rec.min_age || 0));
  const population = sum(used.map((g) => g.population)).toNumber();
  const baseDeaths = sum(used.map((g) => g.deaths)).toNumber();
  const central = estimate(rec.rr, unit, exp, used);
  const low = estimate(rec.rr_low, unit, exp, used);
  const high = estimate(rec.rr_high, unit, exp, used);
  const pick = (key) => ({ low: low[key], central: central[key], high: high[key] });
  return {
    pollutant: rec.pollutant,
    indicator: exp.label,
    c: exp.c,
    c0: exp.c0,
    excess: Math.max(0, exp.c - exp.c0),
    min_age: rec.min_age || 0,
    population,
    base_deaths: baseDeaths,
    // базова смертність на 1000 осіб відповідного віку
    m0_per_1000: population ? (baseDeaths / population) * 1000 : null,
    beta: pick('beta'),
    rr: pick('rr'),
    paf: pick('paf'),
    deaths: pick('deaths'),
    ypll: pick('ypll'),
  };
}

// Повний розрахунок варіанта В2 з паспортом
export function calculateBurden(input, norm) {
  const conc = input.concentrations;
  const results = norm.records.map((rec) => burdenForPollutant(rec, conc, input.groups, norm.concentration_unit));
  const coefficients = Object.fromEntries(norm.records.map((r) => [r.pollutant, {
    rr_per_10: r.rr, rr_low: r.rr_low, rr_high: r.rr_high, c0: r.c0, min_age: r.min_age,
    indicator: r.indicator_name, source: r.source,
  }]));
  return {
    results,
    passport: {
      method: `${norm.source}; формули: RR = exp[beta(C - C0)] (п. 10), beta = ln(RR)/10 (п. 13), ПАФ = (RR - 1)/RR (п. 15), ПС = сума ПАФ * ЗКС * Нас (п. 17), ВРПЖ = сума ПС * ТЖ (п. 18)`,
      outcome: norm.outcome,
      inputs: {
        station_id: input.station_id ?? null,
        year: input.year ?? null,
        pm25_annual_ugm3: conc.pm25,
        no2_annual_ugm3: conc.no2,
        o3_somo35_ugm3_days: conc.o3_somo35,
        age_groups: input.groups.length,
        population_total: input.groups.reduce((a, g) => a + g.population, 0),
        natural_deaths_total: Math.round(input.groups.reduce((a, g) => a + g.deaths, 0) * 10) / 10,
      },
      coefficients,
      norms_version: norm.valid_from,
      note: 'Оцінки за речовинами не підсумовуються: ефекти PM2.5 і NO2 частково перекриваються',
    },
  };
}
