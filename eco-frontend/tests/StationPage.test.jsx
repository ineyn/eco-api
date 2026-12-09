import { describe, expect, test, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import StationPage from '../src/pages/StationPage';
import AqiPanel from '../src/components/AqiPanel';

// ResponsiveContainer з recharts у jsdom не має розмірів - замінюємо заглушкою
vi.mock('../src/components/DailyChart', () => ({ default: () => <div data-testid="chart" /> }));

const pollutant = (p) => ({
  pollutant: p, unit: 'мкг/м3', annual_mean: 18.85, completeness: 94.3, complete: true,
  cleaning: { total: 8264, valid: 8261, suspect: 1, invalid: 2, reasons: {} },
  daily: { complete_days: 345, median: 17, min: 4, max: 90, p90_4: 30, p98: 45 },
  gdk: { mr: 500, sd: 150, hours_over_mr: 0, days_over_sd: 0 },
  limits: { year: { value: 25, violated: false } },
});
const annual = {
  year: 2025, hours_in_year: 8760, records: 8346,
  pollutants: ['PM2.5', 'PM10', 'NO2', 'SO2', 'O3', 'CO'].map(pollutant),
  iza: { value: 5.6, level: 'підвищений' }, somo35: { value: 3000 },
  aqi_distribution: { categories: { 'Добрий': 100, 'Допустимий': 8000 }, incomplete_hours: 900, total_hours: 8346 },
};
const aqi = {
  measured_at: '2025-07-16T12:00:00Z', complete: true, missing: [], dominant: 'O3',
  category: { level: 4, name: 'Незадовільний', color: '#E34234' },
  sub: [{ pollutant: 'O3', value: 150, name: 'Незадовільний', color: '#E34234' }],
};

function makeApi() {
  return {
    list: vi.fn().mockResolvedValue([{ station_id: 'KYIV_001', city: 'Київ', population: 2910994 }]),
    annual: vi.fn().mockResolvedValue(annual),
    daily: vi.fn().mockResolvedValue([]),
    aqi: vi.fn().mockResolvedValue(aqi),
  };
}

describe('StationPage', () => {
  test('таблиця річних показників і інтегральні показники', async () => {
    const api = makeApi();
    render(<StationPage api={api} />);
    expect(await screen.findByText('Річні показники 2025 року')).toBeInTheDocument();
    expect(api.annual).toHaveBeenCalledWith('KYIV_001', 2025);
    expect(screen.getByText('підвищений рівень')).toBeInTheDocument();
    expect(screen.getByTestId('chart')).toBeInTheDocument();
  });

  test('плашка індексу з кольором і назвою категорії з довідника', async () => {
    render(<StationPage api={makeApi()} />);
    const name = await screen.findByText('Незадовільний', { selector: '.aqi-name' });
    expect(name.parentElement).toHaveStyle({ backgroundColor: 'rgb(227, 66, 52)' });
  });

  test('помилка API показується повідомленням', async () => {
    const api = { ...makeApi(), annual: vi.fn().mockRejectedValue(Object.assign(new Error('x'), { request: {} })) };
    render(<StationPage api={api} />);
    expect(await screen.findByText(/Сервер API недоступний/)).toBeInTheDocument();
  });
});

describe('AqiPanel', () => {
  test('неповний набір речовин позначається', () => {
    render(<AqiPanel aqi={{ ...aqi, complete: false, missing: ['SO2'] }} />);
    const warn = screen.getByText(/Неповний набір речовин/);
    expect(within(warn).getByText(/SO₂/)).toBeInTheDocument();
  });
});
