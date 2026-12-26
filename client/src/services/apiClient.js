const TOKEN_STORAGE_KEY = 'relata-auth-token';

/**
 * Ortama göre API istek URL'sini üretir.
 * VITE_API_URL tanımlı değilse aynı origin üzerindeki `/api` proxy'sini kullanır.
 * @param {string} path
 * @param {string} [rawBaseUrl]
 */
export function buildApiUrl(path, rawBaseUrl = import.meta.env?.VITE_API_URL || '') {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const trimmedBase = String(rawBaseUrl || '').trim().replace(/\/+$/, '');
  if (!trimmedBase) {
    return `/api${cleanPath}`;
  }
  const apiPrefix = trimmedBase.endsWith('/api') ? trimmedBase : `${trimmedBase}/api`;
  return `${apiPrefix}${cleanPath}`;
}

export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

export function getStoredToken() {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch (error) {
    console.warn('Oturum belirteci okunamadı:', error);
    return null;
  }
}

export function setStoredToken(token) {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch (error) {
    console.warn('Oturum belirteci kaydedilemedi:', error);
  }
}

async function request(path, { method = 'GET', body, auth = true } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const token = auth ? getStoredToken() : null;
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(buildApiUrl(path), {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    console.error('API bağlantı hatası:', error);
    throw new ApiError('Sunucuya bağlanılamadı. Backend servisinin çalıştığından emin olun.', 0);
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    if (response.status === 401 && auth) {
      setStoredToken(null);
    }
    const message = data?.message || `İstek başarısız oldu (${response.status}).`;
    throw new ApiError(message, response.status, data);
  }

  return data;
}

export const authApi = {
  register: (payload) => request('/auth/register', { method: 'POST', body: payload, auth: false }),
  login: (payload) => request('/auth/login', { method: 'POST', body: payload, auth: false }),
  me: () => request('/auth/me'),
};

export const projectsApi = {
  list: (queryText = '') => {
    const qs = queryText ? `?q=${encodeURIComponent(queryText)}` : '';
    return request(`/projects${qs}`);
  },
  get: (id) => request(`/projects/${encodeURIComponent(id)}`),
  create: (payload) => request('/projects', { method: 'POST', body: payload }),
  update: (id, payload) => request(`/projects/${encodeURIComponent(id)}`, { method: 'PUT', body: payload }),
  remove: (id) => request(`/projects/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

export const snapshotsApi = {
  list: (projectId) => request(`/projects/${encodeURIComponent(projectId)}/snapshots`),
  create: (projectId, payload) =>
    request(`/projects/${encodeURIComponent(projectId)}/snapshots`, {
      method: 'POST',
      body: payload,
    }),
  restore: (projectId, snapshotId) =>
    request(
      `/projects/${encodeURIComponent(projectId)}/snapshots/${encodeURIComponent(snapshotId)}/restore`,
      { method: 'POST' }
    ),
  remove: (projectId, snapshotId) =>
    request(
      `/projects/${encodeURIComponent(projectId)}/snapshots/${encodeURIComponent(snapshotId)}`,
      { method: 'DELETE' }
    ),
};

export const shareApi = {
  toggleShare: (projectId, isPublic) =>
    request(`/projects/${encodeURIComponent(projectId)}/share`, {
      method: 'POST',
      body: { isPublic },
    }),
  getPublic: (slug) => request(`/share/${encodeURIComponent(slug)}`, { auth: false }),
};

export const mssqlApi = {
  listDatabases: (connection) =>
    request('/mssql/databases', { method: 'POST', body: { connection } }),
  createDatabase: (connection, name) =>
    request('/mssql/databases/create', { method: 'POST', body: { connection, name } }),
  listTables: (connection, database) =>
    request('/mssql/tables', { method: 'POST', body: { connection, database } }),
  introspect: (connection, database, tables) =>
    request('/mssql/introspect', { method: 'POST', body: { connection, database, tables } }),
  applySchema: (connection, database, tables, relations) =>
    request('/mssql/apply-schema', {
      method: 'POST',
      body: { connection, database, tables, relations },
    }),
  fetchRows: (connection, database, schema, table, options = {}) => {
    const opts = typeof options === 'number' ? { limit: options } : options || {};
    return request('/mssql/rows', {
      method: 'POST',
      body: { connection, database, schema, table, ...opts },
    });
  },
  executeQuery: (connection, database, sqlText, maxRows = 200) =>
    request('/mssql/query', {
      method: 'POST',
      body: { connection, database, sqlText, maxRows },
    }),
  getObjectDefinition: (connection, database, schema, name, kind) =>
    request('/mssql/object-definition', {
      method: 'POST',
      body: { connection, database, schema, name, kind },
    }),
  diffSchema: (connection, database, tables, relations) =>
    request('/mssql/diff', {
      method: 'POST',
      body: { connection, database, tables, relations },
    }),
  insertRow: (connection, database, schema, table, values) =>
    request('/mssql/rows/insert', {
      method: 'POST',
      body: { connection, database, schema, table, values },
    }),
  updateRow: (connection, database, schema, table, primaryKeys, values) =>
    request('/mssql/rows/update', {
      method: 'POST',
      body: { connection, database, schema, table, primaryKeys, values },
    }),
  deleteRow: (connection, database, schema, table, primaryKeys) =>
    request('/mssql/rows/delete', {
      method: 'POST',
      body: { connection, database, schema, table, primaryKeys },
    }),
};
