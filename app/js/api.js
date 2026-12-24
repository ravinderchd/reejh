// API client: JSON calls with the access token, automatic refresh on 401.
// "/api" on a domain root (Vercel), "/crm/api" when the app sits in a folder (reejhcloset.com/crm/)
export const BASE = new URL('api', document.baseURI).pathname;
const K = { token: 'rc_token', refresh: 'rc_refresh' };

export const session = {
  get token() { return localStorage.getItem(K.token); },
  get refresh() { return localStorage.getItem(K.refresh); },
  set(t, r) { localStorage.setItem(K.token, t); if (r) localStorage.setItem(K.refresh, r); },
  clear() { localStorage.removeItem(K.token); localStorage.removeItem(K.refresh); },
};

export class ApiError extends Error {
  constructor(message, status, data) { super(message); this.status = status; this.data = data || {}; }
}

let refreshing = null;
async function tryRefresh() {
  if (!session.refresh) return false;
  refreshing ??= fetch(BASE + '/auth/refresh', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh: session.refresh }),
  }).then(r => r.json()).then(j => {
    if (j.ok) { session.set(j.data.token, j.data.refresh); return true; }
    session.clear(); return false;
  }).catch(() => false).finally(() => { setTimeout(() => (refreshing = null), 0); });
  return refreshing;
}

export async function api(method, path, body, { raw = false, retry = true } = {}) {
  const headers = {};
  const isForm = body instanceof FormData;
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
  if (session.token) headers.Authorization = 'Bearer ' + session.token;
  let res;
  try {
    res = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : isForm ? body : JSON.stringify(body) });
  } catch {
    throw new ApiError('No connection. Please check the internet and try again.', 0);
  }
  if (res.status === 401 && retry && path !== '/auth/login' && (await tryRefresh())) {
    return api(method, path, body, { raw, retry: false });
  }
  if (raw && res.ok) return res;
  const json = await res.json().catch(() => ({ ok: false, error: 'Unexpected server response (' + res.status + ')' }));
  if (!json.ok) {
    const err = new ApiError(json.error || 'Something went wrong', res.status, json);
    if (res.status === 401) window.dispatchEvent(new CustomEvent('rc:signed-out'));
    if (json.code === 'PASSWORD_CHANGE_REQUIRED') window.dispatchEvent(new CustomEvent('rc:password-required'));
    throw err;
  }
  return json.data;
}

export const get = (p) => api('GET', p);
export const post = (p, b = {}) => api('POST', p, b);
export const put = (p, b = {}) => api('PUT', p, b);
export const del = (p) => api('DELETE', p);

/** Load a protected file (photo) as an object URL. */
export async function blobUrl(path) {
  const res = await api('GET', path, undefined, { raw: true });
  return URL.createObjectURL(await res.blob());
}

export function qs(obj) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(obj)) if (v !== undefined && v !== null && v !== '') p.set(k, v);
  const s = p.toString();
  return s ? '?' + s : '';
}
