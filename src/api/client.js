const baseURL = import.meta.env.VITE_API_BASE_URL || '';

function clearSession() {
  localStorage.removeItem('admin_token');
  localStorage.removeItem('admin_refresh_token');
  localStorage.removeItem('admin_role');
  localStorage.removeItem('admin_email');
  localStorage.removeItem('admin_must_change_password');
  localStorage.removeItem('admin_totp_required');
  localStorage.removeItem('admin_totp_enabled');
}

// Access tokens last 1h; the rotating refresh token (7d, single-use)
// mints a fresh pair transparently on 401 so operators are not kicked
// to a full re-login (password + TOTP) every hour.
let refreshPromise = null;

async function tryRefresh() {
  const refreshToken = localStorage.getItem('admin_refresh_token');
  if (!refreshToken) return false;
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const resp = await fetch(`${baseURL}/api/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: refreshToken }),
        });
        if (!resp.ok) return false;
        const body = await resp.json();
        if (!body.token) return false;
        localStorage.setItem('admin_token', body.token);
        if (body.refresh_token) localStorage.setItem('admin_refresh_token', body.refresh_token);
        if (body.role) localStorage.setItem('admin_role', body.role);
        if (body.email) localStorage.setItem('admin_email', body.email);
        return true;
      } catch {
        return false;
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

export async function api(path, options = {}) {
  console.log('API Request:', path, options);
  const method = (options.method || 'GET').toUpperCase();

  let requestBody = options.body;
  const isMutation = ['POST', 'PUT', 'PATCH'].includes(method);
  if (isMutation && (requestBody === undefined || requestBody === null || requestBody === '')) {
    requestBody = JSON.stringify({});
  } else if (isMutation && typeof requestBody === 'object' && !(requestBody instanceof FormData)) {
    requestBody = JSON.stringify(requestBody);
  }

  const isFormData = typeof FormData !== 'undefined' && requestBody instanceof FormData;
  const url = path.startsWith('http')
    ? path
    : `${baseURL}${path.startsWith('/') ? path : '/' + path}`;

  const doFetch = (token) => fetch(url, {
    ...options,
    method,
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
    body: requestBody,
  });

  let token = localStorage.getItem('admin_token');
  let response = await doFetch(token);

  const isAuthPath = path.includes('/login') || path.includes('/refresh');
  if (response.status === 401 && token && !isAuthPath && localStorage.getItem('admin_refresh_token')) {
    if (await tryRefresh()) {
      token = localStorage.getItem('admin_token');
      response = await doFetch(token);
    }
  }

  if (response.status === 401) {
    // Token expired/invalid and refresh failed — clear session and redirect if not already on login
    if (!window.location.pathname.includes('/login')) {
      clearSession();
      window.location.href = '/login';
    }
  }

  const text = await response.text();
  let body = {};
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = { raw: text };
    }
  }

  if (!response.ok) {
    const errorMsg = body.error || body.message || `Request failed with status ${response.status}`;
    const err = new Error(errorMsg);
    err.status = response.status;
    err.data = body;
    throw err;
  }

  return body;
}
