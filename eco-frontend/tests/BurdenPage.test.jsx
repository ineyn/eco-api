import { describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import BurdenPage from '../src/pages/BurdenPage';

const stationApi = { list: vi.fn().mockResolvedValue([{ station_id: 'KYIV_001' }]) };
const defaults = {
  concentrations: { pm25: 18.85, no2: 35.9, o3_somo35: 3000, days_in_year: 365 },
  groups: [{ age_from: 0, age_to: null, population: 1000, deaths: 10, life_expectancy: 70 }],
  sources: { population: 'Держстат', deaths: 'Держстат', life_table: 'Держстат', natural_share: '' },
};
const triple = (x) => ({ low: x, central: x, high: x });
const result = {
  data: { results: [{ pollutant: 'PM2.5', indicator: 'C', c: 18.85, c0: 0, min_age: 0, beta: triple(0.006), rr: triple(1.12), paf: triple(0.107), deaths: triple(3873), ypll: triple(44842) }] },
  passport: { method: 'Наказ МОЗ № 89', outcome: 'A00-R99', inputs: { pm25_annual_ugm3: 18.85, population_total: 1000, natural_deaths_total: 10, age_groups: 1 }, coefficients: {}, norms_version: '2022-01-17', note: 'не підсумовуються' },
};

describe('BurdenPage (варіант В2)', () => {
  test('дані частини А підставляються у форму автоматично', async () => {
    const api = { defaults: vi.fn().mockResolvedValue(defaults), calculate: vi.fn() };
    render(<BurdenPage api={api} stationApi={stationApi} />);
    expect(await screen.findByDisplayValue('18.85')).toBeInTheDocument();
    expect(api.defaults).toHaveBeenCalledWith('KYIV_001', 2025);
  });

  test('success: результат і паспорт розрахунку', async () => {
    const api = { defaults: vi.fn().mockResolvedValue(defaults), calculate: vi.fn().mockResolvedValue(result) };
    render(<BurdenPage api={api} stationApi={stationApi} />);
    await userEvent.click(await screen.findByText('Розрахувати'));
    expect(await screen.findByText('Паспорт розрахунку')).toBeInTheDocument();
    expect(api.calculate.mock.calls[0][0].concentrations.pm25).toBe(18.85);
  });

  test('error: перелік полів з відповіді 422', async () => {
    const err = Object.assign(new Error('422'), {
      response: { status: 422, data: { error: 'Помилка валідації вхідних даних', details: [{ field: 'concentrations.pm25', message: "значення не може бути від'ємним" }] } },
    });
    const api = { defaults: vi.fn().mockResolvedValue(defaults), calculate: vi.fn().mockRejectedValue(err) };
    render(<BurdenPage api={api} stationApi={stationApi} />);
    const input = await screen.findByDisplayValue('18.85');
    await userEvent.clear(input);
    await userEvent.type(input, '-5');
    await userEvent.click(screen.getByText('Розрахувати'));
    expect(await screen.findByRole('alert')).toHaveTextContent('concentrations.pm25');
  });

  test('loading: кнопка неактивна під час розрахунку', async () => {
    let resolve;
    const api = { defaults: vi.fn().mockResolvedValue(defaults), calculate: vi.fn(() => new Promise((r) => { resolve = r; })) };
    render(<BurdenPage api={api} stationApi={stationApi} />);
    await userEvent.click(await screen.findByText('Розрахувати'));
    expect(screen.getByRole('button', { name: 'Розрахунок…' })).toBeDisabled();
    resolve(result);
    expect(await screen.findByText('Паспорт розрахунку')).toBeInTheDocument();
  });
});
