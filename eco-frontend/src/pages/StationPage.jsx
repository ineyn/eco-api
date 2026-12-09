import { useEffect, useState } from 'react';
import { stationApi as defaultApi } from '../api/ecoApi';
import AqiPanel from '../components/AqiPanel';
import AnnualTable from '../components/AnnualTable';
import DailyChart from '../components/DailyChart';
import { getErrorMessage } from '../utils/format';
import { POLLUTANT_LABELS, num, localInputToIso } from '../utils/eco';

const POLLUTANTS = ['PM2.5', 'PM10', 'NO2', 'SO2', 'O3', 'CO'];

// Сторінка станції: річні показники, індекс якості повітря на момент часу, графік добових середніх
export default function StationPage({ api = defaultApi }) {
  const [stations, setStations] = useState([]);
  const [stationId, setStationId] = useState('');
  const [year, setYear] = useState(2025);
  const [annual, setAnnual] = useState(null);
  const [state, setState] = useState({ loading: true, error: null });
  const [at, setAt] = useState('2025-07-16T15:00');
  const [aqi, setAqi] = useState(null);
  const [pollutant, setPollutant] = useState('PM10');
  const [days, setDays] = useState([]);

  useEffect(() => {
    api.list()
      .then((list) => {
        setStations(list);
        if (list.length) setStationId(list[0].station_id);
        else setState({ loading: false, error: 'Станцій немає. Запустіть генератор: npm run seed:year -- --station KYIV_001 --year 2025' });
      })
      .catch((err) => setState({ loading: false, error: getErrorMessage(err) }));
  }, [api]);

  useEffect(() => {
    if (!stationId) return;
    let alive = true;
    setState({ loading: true, error: null });
    api.annual(stationId, year)
      .then((d) => alive && (setAnnual(d), setState({ loading: false, error: null })))
      .catch((err) => alive && (setAnnual(null), setState({ loading: false, error: getErrorMessage(err) })));
    return () => { alive = false; };
  }, [api, stationId, year]);

  useEffect(() => {
    if (!stationId) return;
    api.daily(stationId, year, pollutant).then(setDays).catch(() => setDays([]));
  }, [api, stationId, year, pollutant]);

  useEffect(() => {
    if (!stationId || !at) return;
    api.aqi(stationId, localInputToIso(at)).then(setAqi).catch(() => setAqi(null));
  }, [api, stationId, at]);

  const current = annual?.pollutants.find((p) => p.pollutant === pollutant);
  const station = stations.find((s) => s.station_id === stationId);
  const dist = annual?.aqi_distribution;

  return (
    <section>
      <div className="page-header">
        <div>
          <h2>Станція моніторингу: річні показники</h2>
          {station && (
            <span className="loaded-at">
              {station.name || station.station_id}, {station.city} · населення {num(station.population, 0)} осіб · часовий пояс Europe/Kyiv
            </span>
          )}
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

      <div className="station-top">
        <div className="card">
          <div className="card-title">
            Індекс за наказом № 590 на момент
            <input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} />
          </div>
          <AqiPanel aqi={aqi} />
        </div>
        {annual && (
          <div className="card">
            <div className="card-title">Річні інтегральні показники</div>
            <div className="mini-stats">
              <div><span>ІЗА</span><b>{num(annual.iza.value)}</b><small>{annual.iza.level} рівень</small></div>
              <div><span>SOMO35 (O₃)</span><b>{num(annual.somo35.value, 0)}</b><small>мкг/м³·доба</small></div>
              <div><span>Годинних записів</span><b>{num(annual.records, 0)}</b><small>з {num(annual.hours_in_year, 0)} год року</small></div>
            </div>
            {dist && (
              <>
                <div className="card-subtitle">Розподіл годин року за категоріями індексу</div>
                <AqiDistribution dist={dist} />
              </>
            )}
          </div>
        )}
      </div>

      {state.error && <div className="alert alert-error">{state.error}</div>}
      {state.loading && <p className="loading">Розрахунок річних показників…</p>}

      {annual && !state.loading && (
        <>
          <h3 className="section-title">Річні показники {annual.year} року</h3>
          <AnnualTable pollutants={annual.pollutants} />
          <p className="note">
            Медіана і перцентилі - за добовими середніми повних діб (не менше 18 годин); P90.4 відповідає 36-му найбільшому значенню року.
            Річна середня - за дійсними годинними значеннями, * - повнота менше 90 %.
          </p>

          <h3 className="section-title">
            Добові середні
            <select value={pollutant} onChange={(e) => setPollutant(e.target.value)}>
              {POLLUTANTS.map((p) => <option key={p} value={p}>{POLLUTANT_LABELS[p]}</option>)}
            </select>
          </h3>
          {current && (
            <DailyChart days={days} pollutant={pollutant} unit={current.unit}
              gdkSd={current.gdk.sd} dayLimit={current.limits.day?.value} />
          )}
        </>
      )}
    </section>
  );
}

function AqiDistribution({ dist }) {
  const total = dist.total_hours || 1;
  const colors = { 'Добрий': '#00DDDD', 'Допустимий': '#50C878', 'Задовільний': '#CFB53B', 'Незадовільний': '#E34234', 'Поганий': '#800000', 'Дуже поганий': '#702963' };
  return (
    <>
      <div className="dist-bar">
        {Object.entries(dist.categories).map(([name, n]) => n > 0 && (
          <div key={name} style={{ width: `${(n / total) * 100}%`, background: colors[name] }} title={`${name}: ${n} год`} />
        ))}
      </div>
      <div className="dist-legend">
        {Object.entries(dist.categories).map(([name, n]) => (
          <span key={name}><i style={{ background: colors[name] }} />{name}: {n} год ({num((n / total) * 100, 1)} %)</span>
        ))}
        <span>неповний набір речовин: {dist.incomplete_hours} год</span>
      </div>
    </>
  );
}
