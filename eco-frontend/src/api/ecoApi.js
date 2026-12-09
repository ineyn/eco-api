import client from './client';

// Набір CRUD-запитів для одного ресурсу API (air-quality або water-quality)
export function createResourceApi(path) {
  return {
    // GET /path?city=...&page=...  -> { data, meta }
    // signal дозволяє скасувати запит, якщо він уже не потрібен
    getAll: (params, { signal } = {}) => client.get(path, { params, signal }).then((res) => res.data),
    getById: (id) => client.get(`${path}/${id}`).then((res) => res.data.data),
    create: (body) => client.post(path, body).then((res) => res.data.data),
    replace: (id, body) => client.put(`${path}/${id}`, body).then((res) => res.data.data),
    update: (id, body) => client.patch(`${path}/${id}`, body).then((res) => res.data.data),
    remove: (id) => client.delete(`${path}/${id}`).then((res) => res.data.data),
  };
}

export const airQualityApi = createResourceApi('/air-quality');
export const waterQualityApi = createResourceApi('/water-quality');

// Перевірка доступності сервера (GET /api/v1)
export const checkApi = () => client.get('/').then((res) => res.data);

// ЛР3. Розрахунки за річним рядом станції можуть тривати кілька секунд
const LONG = { timeout: 30000 };

export const stationApi = {
  list: () => client.get('/stations').then((res) => res.data.data),
  // річні показники: GET /stations/:id/stats?period=year&year=
  annual: (id, year) => client.get(`/stations/${id}/stats`, { params: { period: 'year', year }, ...LONG }).then((res) => res.data.data),
  // добові агрегати: GET /stations/:id/stats?period=day&year=&pollutant=
  daily: (id, year, pollutant) =>
    client.get(`/stations/${id}/stats`, { params: { period: 'day', year, pollutant }, ...LONG }).then((res) => res.data.data),
  // індекс якості повітря на момент часу
  aqi: (id, at) => client.get(`/stations/${id}/aqi`, { params: { at } }).then((res) => res.data.data),
  alerts: (id, params) => client.get(`/stations/${id}/alerts`, { params }).then((res) => res.data),
  aggregate: (id, year) => client.post(`/stations/${id}/aggregate`, null, { params: { year }, ...LONG }).then((res) => res.data.data),
};

export const normsApi = {
  get: (name) => client.get(`/norms/${name}`).then((res) => res.data.data),
};

// Варіант В2: тягар хвороб від PM2.5, NO2 і O3 (наказ МОЗ № 89)
export const burdenApi = {
  defaults: (station_id, year) =>
    client.get('/burden/defaults', { params: { station_id, year }, ...LONG }).then((res) => res.data.data),
  // відповідь: { data: { results }, passport }
  calculate: (body) => client.post('/burden', body).then((res) => res.data),
};
