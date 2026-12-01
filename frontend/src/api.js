const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '';

const TOKEN_KEY = 'refugee_token';
export const getToken = () => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } };
export const setToken = (token) => { try { token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY); } catch { /* storage blocked */ } };

async function request(path, options = {}) {
  const token = getToken();
  const headers = { ...(options.headers ?? {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (response.status === 204) return {};
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = Array.isArray(payload.detail) ? payload.detail.map((d) => d.msg).join('; ') : payload.detail;
    const error = new Error(detail ?? `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return payload;
}

const json = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
export const registerUser = (body) => request('/api/auth/register', json('POST', body));
export const loginUser = (body) => request('/api/auth/login', json('POST', body));
export const fetchMe = () => request('/api/auth/me');
export const updateProfile = (fullName) => request('/api/auth/profile', json('PATCH', { full_name: fullName }));
export const updatePassword = (currentPassword, newPassword) => request('/api/auth/password', json('POST', {
  current_password: currentPassword,
  new_password: newPassword,
}));
export const saveSearch = ({ country, conflictType, conflictLevel, cost, perUnit, title }) => request('/api/searches', json('POST', {
  country, conflict_type: conflictType || null, conflict_level: conflictLevel, cost_per_person_usd: cost, people_per_unit: perUnit, title: title || null }));
export const listSearches = () => request('/api/searches');
export const getSearch = (id) => request(`/api/searches/${id}`);
export const deleteSearch = (id) => request(`/api/searches/${id}`, { method: 'DELETE' });
export const fetchPredictionOptions = () => request('/api/prediction-options');
export const runUnifiedPrediction = ({ origin, destinations, startYear, years, conflictIntensity }) => request('/api/predictions', json('POST', {
  origin, destinations: destinations ?? null, start_year: startYear, years, conflict_intensity: conflictIntensity,
}));
export const saveOriginScenario = ({ origin, destinations, startYear, years, conflictIntensity, title }) => request('/api/origin-scenarios', json('POST', {
  origin, destinations: destinations ?? null, start_year: startYear, years, conflict_intensity: conflictIntensity, title: title || null,
}));
export const listOriginScenarios = () => request('/api/origin-scenarios');
export const getOriginScenario = (id) => request(`/api/origin-scenarios/${id}`);
export const deleteOriginScenario = (id) => request(`/api/origin-scenarios/${id}`, { method: 'DELETE' });
export const fetchAdminUsers = () => request('/api/admin/users');
export const updateAdminUser = (id, changes) => request(`/api/admin/users/${id}`, json('PATCH', changes));
export const fetchDashboardData = ({ country, year } = {}) => {
  const params = new URLSearchParams();
  if (country) params.set('country', country);
  if (year) {
    params.set('year_from', String(year));
    params.set('year_to', String(year));
  }
  return request(`/api/data${params.size ? `?${params}` : ''}`);
};

export const fetchYears = (options) => request('/api/years', options);

export const fetchMapData = ({ year, mode, country, signal }) => {
  const params = new URLSearchParams({ year: String(year), mode });
  if (country) params.set('country', country);
  return request(`/api/map?${params}`, { signal });
};

export const fetchCountryDetail = ({ country, mode, year, signal }) => {
  const params = new URLSearchParams({ mode });
  if (year !== undefined && year !== null) params.set('year', String(year));
  return request(`/api/country/${encodeURIComponent(country)}?${params}`, { signal });
};

export const fetchForecast = ({ country, startYear, years, conflictType = "", conflictLevel = 50, signal }) => {
  const params = new URLSearchParams({ country, start_year: String(startYear), years: String(years), });
  if (conflictType) { params.set("conflict_type", conflictType); params.set("conflict_level", String(conflictLevel)); }
  return request(`/api/forecast?${params}`, { signal });
};
