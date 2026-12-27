const BASE = import.meta.env.VITE_API_BASE || '';
const TOKEN_KEY = 'lt_admin_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function request(method, url, { body } = {}) {
  const token = getToken();
  const res = await fetch(BASE + url, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const json = await res.json().catch(() => ({}));
  if (!(res.ok || res.status === 201) || json.code !== 0) {
    if (res.status === 401 && !url.includes('/admin/login')) {
      setToken('');
      if (location.hash !== '#/login') location.hash = '#/login';
    }
    const err = new Error(json.message || `请求失败（${res.status}）`);
    err.status = res.status;
    throw err;
  }
  return json.data;
}

export const api = {
  login: (username, password) => request('POST', '/api/admin/login', { body: { username, password } }),
  overview: () => request('GET', '/api/admin/stats/overview'),

  questions: (params = {}) => {
    const q = new URLSearchParams();
    if (params.stage) q.set('stage', params.stage);
    if (params.keyword) q.set('keyword', params.keyword);
    const qs = q.toString();
    return request('GET', '/api/admin/questions' + (qs ? '?' + qs : ''));
  },
  createQuestion: (body) => request('POST', '/api/admin/questions', { body }),
  updateQuestion: (id, body) => request('PUT', `/api/admin/questions/${id}`, { body }),

  items: () => request('GET', '/api/admin/items'),
  updateItem: (id, body) => request('PUT', `/api/admin/items/${id}`, { body }),

  orders: (params = {}) => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== '' && v !== null && v !== undefined) q.set(k, v);
    });
    return request('GET', '/api/admin/orders?' + q.toString());
  },
  compensate: (body) => request('POST', '/api/admin/orders/compensate', { body }),

  trees: (params = {}) => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== '' && v !== null && v !== undefined) q.set(k, v);
    });
    return request('GET', '/api/admin/trees?' + q.toString());
  },
  triggerEvent: (treeId, eventType) => request('POST', `/api/admin/trees/${treeId}/trigger-event`, { body: { eventType } })
};
