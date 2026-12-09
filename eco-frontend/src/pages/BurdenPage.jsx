import { useEffect, useState } from 'react';
import { burdenApi as defaultBurdenApi, stationApi as defaultStationApi } from '../api/ecoApi';
import { getErrorMessage } from '../utils/format';
import { POLLUTANT_LABELS, num, sig } from '../utils/eco';

// Варіант В2. Форма розрахунку тягаря хвороб від PM2.5, NO2 і O3 (наказ МОЗ № 89)
// Стани: loading (підстановка даних / розрахунок), error (помилка з переліком полів), success (результат + паспорт)
export default function BurdenPage({ api = defaultBurdenApi, stationApi = defaultStationApi }) {
  const [stations, setStations] = useState([]);
  const [stationId, setStationId] = useState('');
  const [year, setYear] = useState(2025);
  const [form, setForm] = useState(null);
  const [sources, setSources] = useState(null);
  const [status, setStatus] = useState({ state: 'loading', message: 'Підстановка даних з частини А…' });
  const [result, setResult] = useState(null);

  useEffect(() => {
    stationApi.list()
      .then((list) => { setStations(list); if (list.length) setStationId(list[0].station_id); })
      .catch((err) => setStatus({ state: 'error', message: getErrorMessage(err) }));
  }, [stationApi]);

  // дані з частини А підставляються у форму автоматично
  useEffect(() => {
    if (!stationId) return;
    setStatus({ state: 'loading', message: 'Підстановка даних з частини А…' });
    setResult(null);
    api.defaults(stationId, year)
      .then((d) => {
        setForm({
          pm25: String(d.concentrations.pm25 ?? ''),
          no2: String(d.concentrations.no2 ?? ''),
          o3_somo35: String(d.concentrations.o3_somo35 ?? ''),
          days_in_year: d.concentrations.days_in_year,
          groups: d.groups.map((g) => ({ ...g, population: String(g.population), deaths: String(g.deaths), life_expectancy: String(g.life_expectancy) })),
        });
        setSources(d.sources);
        setStatus({ state: 'idle' });
      })
      .catch((err) => setStatus({ state: 'error', message: getErrorMessage(err) }));
  }, [api, stationId, year]);

  const setField = (name, value) => setForm({ ...form, [name]: value });
  const setGroup = (i, name, value) =>
    setForm({ ...form, groups: form.groups.map((g, j) => (j === i ? { ...g, [name]: value } : g)) });

  const toNum = (v) => (v === '' ? null : Number(String(v).replace(',', '.')));

  const submit = async (e) => {
    e.preventDefault();
    setStatus({ state: 'loading', message: 'Розрахунок…' });
    setResult(null);
    const body = {
      station_id: stationId,
      year,
      concentrations: { pm25: toNum(form.pm25), no2: toNum(form.no2), o3_somo35: toNum(form.o3_somo35), days_in_year: form.days_in_year },
      groups: form.groups.map((g) => ({
        age_from: g.age_from, age_to: g.age_to,
        population: toNum(g.population), deaths: toNum(g.deaths), life_expectancy: toNum(g.life_expectancy),
      })),
    };
    try {
      const res = await api.calculate(body);
      setResult(res);
      setStatus({ state: 'success' });
    } catch (err) {
      const details = err.response?.data?.details;
      setStatus({ state: 'error', message: details ? err.response.data.error : getErrorMessage(err), details });
    }
  };

  const busy = status.state === 'loading';

  return (
    <section>
      <div className="page-header">
        <div>
          <h2>Варіант В2. Тягар хвороб від PM2.5, NO₂ і O₃</h2>
          <span className="loaded-at">Наказ МОЗ від 17.01.2022 № 89, розділ III, табл. 1</span>
        </div>
        <div className="page-actions">
          <label className="inline-field">
            Станція
            <select value={stationId} onChange={(e) => setStationId(e.target.value)}>
              {stations.map((s) => <option key={s.station_id} value={s.station_id}>{s.station_id}</option>)}
            </select>
          </label>
          <label className="inline-field">
            Рік
            <input type="number" value={year} min={2000} max={2100} onChange={(e) => setYear(Number(e.target.value))} />
          </label>
        </div>
      </div>

      {form && (
        <form className="card burden-form" onSubmit={submit}>
          <div className="card-title">Вхідні дані (підставлено з частини А, можна змінити)</div>
          <div className="form-grid">
            <label>
              Річна середня PM2.5, мкг/м³
              <input name="pm25" value={form.pm25} onChange={(e) => setField('pm25', e.target.value)} />
            </label>
            <label>
              Річна середня NO₂, мкг/м³
              <input name="no2" value={form.no2} onChange={(e) => setField('no2', e.target.value)} />
            </label>
            <label>
              SOMO35 для O₃, мкг/м³·доба
              <input name="o3_somo35" value={form.o3_somo35} onChange={(e) => setField('o3_somo35', e.target.value)} />
            </label>
          </div>
          <details className="groups">
            <summary>Населення, природні смерті і очікувана тривалість життя за віковими групами ({form.groups.length} груп)</summary>
            <table className="data-table compact">
              <thead><tr><th>Вік</th><th className="num">Населення</th><th className="num">Смерті (A00-R99)</th><th className="num">ТЖ, років</th></tr></thead>
              <tbody>
                {form.groups.map((g, i) => (
                  <tr key={g.age_from}>
                    <td>{g.age_to === null ? `${g.age_from}+` : `${g.age_from}-${g.age_to}`}</td>
                    <td className="num"><input value={g.population} onChange={(e) => setGroup(i, 'population', e.target.value)} /></td>
                    <td className="num"><input value={g.deaths} onChange={(e) => setGroup(i, 'deaths', e.target.value)} /></td>
                    <td className="num"><input value={g.life_expectancy} onChange={(e) => setGroup(i, 'life_expectancy', e.target.value)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {sources && <p className="note">{sources.population}. {sources.deaths}. {sources.life_table}. {sources.natural_share}.</p>}
          </details>
          <div className="form-buttons">
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Розрахунок…' : 'Розрахувати'}</button>
          </div>
        </form>
      )}

      {status.state === 'loading' && <p className="loading">{status.message}</p>}
      {status.state === 'error' && (
        <div className="alert alert-error" role="alert">
          {status.message}
          {status.details && (
            <ul>{status.details.map((d) => <li key={d.field + d.message}><code>{d.field}</code>: {d.message}</li>)}</ul>
          )}
        </div>
      )}
      {status.state === 'success' && result && <BurdenResult result={result} />}
    </section>
  );
}

function Triple({ t, fmt, bold }) {
  const c = fmt(t.central);
  return (
    <>
      {bold ? <b>{c}</b> : c}
      <div className="ci">{fmt(t.low)} - {fmt(t.high)}</div>
    </>
  );
}

function BurdenResult({ result }) {
  const { results } = result.data;
  const p = result.passport;
  return (
    <div className="card">
      <div className="card-title">Результат: центральна оцінка (нижня - верхня межа 95 % ДІ)</div>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Речовина</th><th className="num">C або показник</th><th className="num">C0</th><th className="num">Вік</th>
              <th className="num">beta, на 1 мкг/м³</th><th className="num">RR</th><th className="num">ПАФ</th>
              <th className="num">Передчасні смерті, осіб/рік</th><th className="num">ВРПЖ, років</th>
            </tr>
          </thead>
          <tbody>
            {results.map((r) => (
              <tr key={r.pollutant}>
                <td><b>{POLLUTANT_LABELS[r.pollutant]}</b> <span className="unit">{r.indicator}</span></td>
                <td className="num">{num(r.c, 2)}</td>
                <td className="num">{num(r.c0)}</td>
                <td className="num">{r.min_age ? `${r.min_age}+` : 'усі'}</td>
                <td className="num">{sig(r.beta.central, 4)}</td>
                <td className="num"><Triple t={r.rr} fmt={(x) => sig(x, 5)} /></td>
                <td className="num"><Triple t={r.paf} fmt={(x) => sig(x, 3)} /></td>
                <td className="num"><Triple t={r.deaths} fmt={(x) => num(x, 0)} bold /></td>
                <td className="num"><Triple t={r.ypll} fmt={(x) => num(x, 0)} bold /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="note">{p.note}.</p>
      <div className="card-subtitle">Паспорт розрахунку</div>
      <dl className="details passport">
        <dt>Методика</dt><dd>{p.method}</dd>
        <dt>Наслідок</dt><dd>{p.outcome}</dd>
        <dt>Вхідні дані</dt>
        <dd>
          PM2.5 = {num(p.inputs.pm25_annual_ugm3)} мкг/м³; NO₂ = {num(p.inputs.no2_annual_ugm3)} мкг/м³; SOMO35 = {num(p.inputs.o3_somo35_ugm3_days)} мкг/м³·доба;
          населення {num(p.inputs.population_total, 0)} осіб, природних смертей {num(p.inputs.natural_deaths_total, 1)} за рік ({p.inputs.age_groups} вікових груп)
        </dd>
        <dt>Коефіцієнти</dt>
        <dd>
          {Object.entries(p.coefficients).map(([k, c]) => (
            <div key={k}>{POLLUTANT_LABELS[k]}: RR = {num(c.rr_per_10, 4)} ({num(c.rr_low, 4)} - {num(c.rr_high, 4)}) на 10 мкг/м³, C0 = {c.c0}, вік {c.min_age ? `${c.min_age}+` : 'усі'}</div>
          ))}
        </dd>
        <dt>Версія довідника</dt><dd>burden-89.json, valid_from {p.norms_version}</dd>
      </dl>
    </div>
  );
}
