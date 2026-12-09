// Endpoint'и станції: статистика за період, індекс, перевищення, вхідні дані варіанта В2
import '../../src/config/env.js';
import request from 'supertest';
import mongoose from 'mongoose';
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import app from '../../src/app.js';
import Station from '../../src/models/Station.js';
import Measurement from '../../src/models/Measurement.js';
import { generateYear } from '../../src/eco/generator.js';
import { cleanValue } from '../../src/eco/clean.js';
import { aggregateYear } from '../../src/services/ecoService.js';
import { TEST_URI } from './db.js';

const ID = 'TEST_KYIV';

beforeAll(async () => {
  await mongoose.connect(TEST_URI, { serverSelectionTimeoutMS: 10000 });
  await mongoose.connection.db.dropDatabase();
  await Station.create({ station_id: ID, city: 'Київ', population: 2910994, settlement_type: 'city' });
  const { hours } = generateYear({ station_id: 'KYIV_001', year: 2025 });
  await Measurement.insertMany(hours.map((h) => ({
    station_id: ID, measured_at: h.measured_at,
    pollutants: Object.entries(h.values).map(([p, r]) => cleanValue(p, r.value, r.unit)),
  })));
  await aggregateYear(ID, 2025);
});

afterAll(async () => {
  if (mongoose.connection.readyState === 1) await mongoose.connection.db.dropDatabase();
  await mongoose.disconnect();
});

describe('Станції', () => {
  test('GET /stations - список', async () => {
    const res = await request(app).get('/api/v1/stations').expect(200);
    expect(res.body.data[0]).toMatchObject({ station_id: ID, population: 2910994, settlement_type: 'city' });
  });

  test('GET /stations/:id/stats?period=year - річні показники', async () => {
    const res = await request(app).get(`/api/v1/stations/${ID}/stats?period=year&year=2025`).expect(200);
    const d = res.body.data;
    expect(d.hours_in_year).toBe(8760);
    const pm = d.pollutants.find((p) => p.pollutant === 'PM2.5');
    expect(pm.annual_mean).toBeCloseTo(18.85, 1);
    expect(pm.completeness).toBeGreaterThan(90);
    expect(pm.cleaning.invalid).toBe(2);
    expect(pm.daily.complete_days).toBeGreaterThan(330);
    expect(d.somo35.value).toBeGreaterThan(0);
    expect(d.iza.parts).toHaveLength(6);
    expect(Object.values(d.aqi_distribution.categories).reduce((a, b) => a + b, 0)).toBeGreaterThan(8000);
  });

  test('period=day - добові агрегати з повнотою', async () => {
    const res = await request(app).get(`/api/v1/stations/${ID}/stats?period=day&year=2025&pollutant=O3`).expect(200);
    expect(res.body.data.length).toBeGreaterThan(300);
    const day = res.body.data[0];
    expect(day).toHaveProperty('max8h');
    expect(day.hours_in_day).toBe(24);
    const dst = res.body.data.find((x) => x.date === '2025-03-30');
    if (dst) expect(dst.hours_in_day).toBe(23);
  });

  test('period=hour - годинні значення за добу', async () => {
    const res = await request(app)
      .get(`/api/v1/stations/${ID}/stats?period=hour&from=2025-06-01T00:00:00Z&to=2025-06-02T00:00:00Z`)
      .expect(200);
    expect(res.body.data.length).toBeGreaterThan(18);
  });

  test('GET /aqi - індекс на момент часу з підіндексами', async () => {
    const res = await request(app).get(`/api/v1/stations/${ID}/aqi?at=2025-07-16T12:00:00Z`).expect(200);
    expect(res.body.data.category).toHaveProperty('color');
    expect(res.body.data.sub.length).toBeGreaterThan(0);
  });

  test('GET /alerts - перевищення, відсортовані за кратністю', async () => {
    const res = await request(app).get(`/api/v1/stations/${ID}/alerts?year=2025&limit=5`).expect(200);
    expect(res.body.meta.total).toBeGreaterThan(0);
    expect(res.body.data[0].ratio).toBeGreaterThanOrEqual(res.body.data[1].ratio);
  });

  test('GET /burden/defaults - дані частини А підставляються у форму В2', async () => {
    const res = await request(app).get(`/api/v1/burden/defaults?station_id=${ID}&year=2025`).expect(200);
    expect(res.body.data.concentrations.pm25).toBeCloseTo(18.85, 1);
    expect(res.body.data.groups).toHaveLength(17);
  });

  test('422: некоректні параметри запиту', async () => {
    const res = await request(app).get(`/api/v1/stations/${ID}/stats?period=week&year=abc`).expect(422);
    const fields = res.body.details.map((d) => d.field);
    expect(fields).toContain('period');
    expect(fields).toContain('year');
  });

  test('422: period=hour без меж періоду', async () => {
    await request(app).get(`/api/v1/stations/${ID}/stats?period=hour`).expect(422);
  });

  test('404: невідома станція', async () => {
    await request(app).get('/api/v1/stations/NOPE/stats?period=year&year=2025').expect(404);
  });
});
