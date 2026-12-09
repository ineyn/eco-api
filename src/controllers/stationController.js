import * as eco from '../services/ecoService.js';

const notFound = (res, id) => res.status(404).json({ success: false, error: `Станцію ${id} не знайдено` });

export async function list(req, res) {
  const data = await eco.getStations();
  res.json({ success: true, data, meta: { count: data.length } });
}

export async function getOne(req, res) {
  const station = await eco.getStation(req.params.stationId);
  if (!station) return notFound(res, req.params.stationId);
  res.json({ success: true, data: station });
}

// Статистика за період: period=hour (годинні значення), day (добові агрегати), year (річні показники)
export async function stats(req, res) {
  const { stationId } = req.params;
  if (!(await eco.getStation(stationId))) return notFound(res, stationId);
  const { period, year, from, to, pollutant } = req.valid.query;

  if (period === 'hour') {
    const data = await eco.hourlyValues(stationId, from, to, pollutant);
    return res.json({ success: true, period, data, meta: { count: data.length } });
  }
  if (period === 'day') {
    const data = await eco.dailyValues(stationId, year, pollutant);
    return res.json({ success: true, period, data, meta: { count: data.length } });
  }
  const data = await eco.annualIndicators(stationId, year);
  res.json({ success: true, period, data });
}

// Індекс якості повітря на момент часу з підіндексами за речовинами
export async function aqi(req, res) {
  const { stationId } = req.params;
  if (!(await eco.getStation(stationId))) return notFound(res, stationId);
  const data = await eco.aqiAt(stationId, req.valid.query.at);
  if (!data) return res.status(404).json({ success: false, error: 'Немає вимірювань до вказаного моменту' });
  res.json({ success: true, data });
}

export async function alerts(req, res) {
  const { stationId } = req.params;
  if (!(await eco.getStation(stationId))) return notFound(res, stationId);
  const [data, total] = await eco.alerts(stationId, req.valid.query);
  res.json({ success: true, data, meta: { count: data.length, total } });
}

// Перерахунок добових агрегатів і перевищень (daily_stats, alerts)
export async function aggregate(req, res) {
  const { stationId } = req.params;
  if (!(await eco.getStation(stationId))) return notFound(res, stationId);
  const data = await eco.aggregateYear(stationId, req.valid.query.year);
  res.json({ success: true, message: 'Агрегати перераховано', data });
}
