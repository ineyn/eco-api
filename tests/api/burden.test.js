// Endpoint розрахунку варіанта В2 (не потребує бази даних)
import request from 'supertest';
import { describe, test, expect } from 'vitest';
import app from '../../src/app.js';
import { groupsFromDemography } from '../../src/eco/burden89/burden.js';
import { loadNorm } from '../../src/eco/norms/index.js';

const groups = groupsFromDemography(loadNorm('demography-kyiv'));
const body = { station_id: 'KYIV_001', year: 2025, concentrations: { pm25: 18.85, no2: 35.9, o3_somo35: 3000 }, groups };

describe('POST /api/v1/burden', () => {
  test('200: результат за трьома речовинами і паспорт розрахунку', async () => {
    const res = await request(app).post('/api/v1/burden').send(body).expect(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.results.map((r) => r.pollutant)).toEqual(['PM2.5', 'NO2', 'O3']);
    const pm = res.body.data.results[0];
    expect(Number(pm.deaths.central.toPrecision(3))).toBe(3870);
    expect(res.body.passport.method).toContain('№ 89');
    expect(res.body.passport.inputs.pm25_annual_ugm3).toBe(18.85);
    expect(res.body.passport.coefficients.NO2.c0).toBe(20);
    expect(res.body.passport.norms_version).toBe('2022-01-17');
  });

  test("422: від'ємна концентрація і порожній список груп", async () => {
    const res = await request(app)
      .post('/api/v1/burden')
      .send({ concentrations: { pm25: -5, no2: 30, o3_somo35: 100 }, groups: [] })
      .expect(422);
    const fields = res.body.details.map((d) => d.field);
    expect(fields).toContain('concentrations.pm25');
    expect(fields).toContain('groups');
  });

  test('422: смертей більше, ніж населення; age_to < age_from', async () => {
    const res = await request(app)
      .post('/api/v1/burden')
      .send({ ...body, groups: [{ age_from: 30, age_to: 20, population: 10, deaths: 50, life_expectancy: 40 }] })
      .expect(422);
    const fields = res.body.details.map((d) => d.field);
    expect(fields).toContain('groups.0.age_to');
    expect(fields).toContain('groups.0.deaths');
  });

  test('422: відсутні концентрації', async () => {
    const res = await request(app).post('/api/v1/burden').send({ groups }).expect(422);
    expect(res.body.details[0].field).toBe('concentrations');
  });
});
