import { calculateBurden, groupsFromDemography } from '../eco/burden89/burden.js';
import { loadNorm } from '../eco/norms/index.js';
import * as eco from '../services/ecoService.js';

// POST /burden - розрахунок варіанта В2 з паспортом розрахунку
export function calculate(req, res) {
  const input = req.valid.body;
  const { results, passport } = calculateBurden(input, loadNorm('burden-89'));
  const demo = loadNorm('demography-kyiv');
  passport.demography = { source_population: demo.population_source, source_deaths: demo.deaths_source, source_life_table: demo.life_table_source };
  res.json({ success: true, data: { results }, passport });
}

// GET /burden/defaults?station_id=&year= - вхідні дані для форми: річні показники з частини А + демографія
export async function defaults(req, res) {
  const { station_id, year } = req.valid.query;
  const station = await eco.getStation(station_id);
  if (!station) return res.status(404).json({ success: false, error: `Станцію ${station_id} не знайдено` });

  const annual = await eco.annualIndicators(station_id, year);
  const get = (p) => annual.pollutants.find((x) => x.pollutant === p);
  const demo = loadNorm('demography-kyiv');
  res.json({
    success: true,
    data: {
      station_id, year,
      concentrations: {
        pm25: get('PM2.5').annual_mean,
        no2: get('NO2').annual_mean,
        o3_somo35: annual.somo35.value,
        days_in_year: Math.round(annual.hours_in_year / 24),
      },
      completeness: { pm25: get('PM2.5').completeness, no2: get('NO2').completeness, o3_days: annual.somo35.days },
      groups: groupsFromDemography(demo),
      population_station: station.population,
      sources: {
        concentrations: `Частина А: річні показники станції ${station_id} за ${year} рік`,
        population: demo.population_source,
        deaths: demo.deaths_source,
        life_table: demo.life_table_source,
        natural_share: demo.natural_share_note,
      },
    },
  });
}
