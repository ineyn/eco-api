// Генератор річного ряду годинних вимірювань (синтетичні дані для станції).
// Добовий цикл + сезонність + шум + пропуски + епізоди пікових концентрацій + некоректні значення.
// Генератор детермінований: однакові station і year дають однаковий ряд.
import { yearBounds, hoursInYear, localParts, dayOfYear } from './time.js';
import { MOLAR_MASS, MOLAR_VOLUME } from './units.js';

// Генератор псевдовипадкових чисел mulberry32
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashSeed(str) {
  let h = 2166136261;
  for (const ch of str) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return h >>> 0;
}

const seasonal = (doy, amp, peak) => 1 + amp * Math.cos((2 * Math.PI * (doy - peak)) / 365);
const bell = (h, center, width) => Math.exp(-((h - center) ** 2) / width);
const traffic = (h) => 1 + 0.45 * bell(h, 8, 4) + 0.5 * bell(h, 19, 5) - 0.25 * bell(h, 4, 6);
const pmDaily = (h) => 1 + 0.2 * bell(h, 9, 6) + 0.3 * bell(h, 21, 8);
const o3Daily = (h) => 0.55 + 0.75 * bell(h, 15, 12);

const r1 = (v) => Math.round(v * 10) / 10;
const r3 = (v) => Math.round(v * 1000) / 1000;
const toPpb = (ug, M) => (ug * MOLAR_VOLUME) / M;

export function generateYear({ station_id = 'KYIV_001', year = 2025, seed } = {}) {
  const rand = mulberry32(seed ?? hashSeed(`${station_id}:${year}`));
  const gauss = () => {
    const u = 1 - rand();
    const v = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  const randInt = (a, b) => a + Math.floor(rand() * (b - a + 1));

  const N = hoursInYear(year);
  const { from } = yearBounds(year);

  // епізоди пікових концентрацій: 3-5 штук
  const nEpisodes = randInt(3, 5);
  const episodes = [];
  for (let i = 0; i < nEpisodes; i += 1) {
    const summer = i === 1; // один епізод - літня спека з високим озоном
    const start = summer ? randInt(4300, 5200) : randInt(0, N - 120);
    const length = randInt(48, 96);
    episodes.push({
      start, length, type: summer ? 'спека (озон)' : 'застій повітря / задимлення',
      mult: summer ? { O3: 1.6, 'PM2.5': 1.3, PM10: 1.3 } : { 'PM2.5': 2.6 + rand(), PM10: 2.2 + rand(), NO2: 1.6, CO: 1.7, SO2: 1.4 },
    });
  }
  const episodeMult = (i, p) => {
    let m = 1;
    for (const e of episodes) {
      if (i >= e.start && i < e.start + e.length && e.mult[p]) {
        const x = (i - e.start) / e.length; // плавний підйом і спад
        m *= 1 + (e.mult[p] - 1) * Math.sin(Math.PI * x);
      }
    }
    return m;
  };

  // пропуски: блоки по кілька діб, коли станція не працює, і окремі години
  const offline = new Set();
  const blocks = [];
  for (let b = 0; b < 2; b += 1) {
    const start = randInt(0, N - 120);
    const len = randInt(3, 4) * 24;
    blocks.push({ start, length: len, what: 'станція' });
    for (let i = start; i < start + len; i += 1) offline.add(i);
  }
  for (let i = 0; i < N; i += 1) if (rand() < 0.035) offline.add(i);

  // відмови окремих сенсорів
  const sensorGaps = { SO2: [randInt(0, N - 300), 240], O3: [randInt(0, N - 200), 120] };
  const sensorOff = (p, i) => {
    const g = sensorGaps[p];
    return (g && i >= g[0] && i < g[0] + g[1]) || rand() < 0.01;
  };

  let w = 0; // метеорологічний фактор (застій повітря)
  const noise = { 'PM2.5': 0, PM10: 0, NO2: 0, SO2: 0, O3: 0, CO: 0 };
  const hours = [];

  for (let i = 0; i < N; i += 1) {
    const t = new Date(from.getTime() + i * 3600000);
    const lp = localParts(t);
    const h = lp.hour;
    const doy = dayOfYear(lp);

    w = 0.97 * w + Math.sqrt(1 - 0.97 ** 2) * 0.45 * gauss();
    for (const p of Object.keys(noise)) noise[p] = 0.8 * noise[p] + 0.6 * 0.25 * gauss();
    const n = (p) => Math.exp(noise[p] - 0.04);

    const pm25 = 15 * seasonal(doy, 0.35, 15) * pmDaily(h) * Math.exp(w) * n('PM2.5') * episodeMult(i, 'PM2.5');
    const pm10 = pm25 * 1.45 + 8 * seasonal(doy, 0.3, 120) * n('PM10') * episodeMult(i, 'PM10');
    const no2 = 30 * seasonal(doy, 0.25, 15) * traffic(h) * Math.exp(0.8 * w) * n('NO2') * episodeMult(i, 'NO2');
    const so2 = 6 * seasonal(doy, 0.4, 15) * Math.exp(0.5 * w) * n('SO2') * episodeMult(i, 'SO2');
    const o3 = 58 * seasonal(doy, 0.45, 190) * o3Daily(h) * Math.exp(-0.4 * w) * n('O3') * episodeMult(i, 'O3');
    const co = 0.5 * seasonal(doy, 0.35, 15) * traffic(h) * Math.exp(0.7 * w) * n('CO') * episodeMult(i, 'CO');

    if (offline.has(i)) continue;

    // сенсори газів віддають ppb (CO - ppm), сенсори пилу - мкг/м3
    const raw = {
      'PM2.5': { value: r1(pm25), unit: 'мкг/м3' },
      PM10: { value: r1(pm10), unit: 'мкг/м3' },
      NO2: { value: r1(toPpb(no2, MOLAR_MASS.NO2)), unit: 'ppb' },
      SO2: { value: r1(toPpb(so2, MOLAR_MASS.SO2)), unit: 'ppb' },
      O3: { value: r1(toPpb(o3, MOLAR_MASS.O3)), unit: 'ppb' },
      CO: { value: r3(toPpb(co, MOLAR_MASS.CO)), unit: 'ppm' }, // мг/м3 -> ppm тією ж формулою
    };
    for (const p of Object.keys(raw)) if (sensorOff(p, i)) delete raw[p];
    hours.push({ index: i, measured_at: t, values: raw });
  }

  // некоректні та сумнівні значення
  const injected = [
    ['PM2.5', -2.5, 'invalid'], ['NO2', -1.2, 'invalid'], ['PM10', 2600, 'invalid'], ['CO', 150, 'invalid'],
    ['O3', -4, 'invalid'], ['SO2', 1200, 'invalid'], ['PM2.5', 1500, 'invalid'], ['NO2', -0.4, 'invalid'],
    ['PM2.5', 620, 'suspect'], ['NO2', 270, 'suspect'], ['CO', 35, 'suspect'],
  ];
  const injectedAt = [];
  for (const [p, value, kind] of injected) {
    let rec;
    do rec = hours[randInt(0, hours.length - 1)]; while (!rec.values[p]);
    rec.values[p] = { ...rec.values[p], value };
    injectedAt.push({ pollutant: p, value, kind, measured_at: rec.measured_at });
  }

  return {
    hours,
    meta: {
      station_id, year, total_hours: N, records: hours.length, offline_hours: offline.size,
      offline_blocks: blocks, sensor_gaps: sensorGaps,
      episodes: episodes.map((e) => ({ ...e, start_time: new Date(from.getTime() + e.start * 3600000) })),
      injected: injectedAt,
    },
  };
}
