const SESSION_KEY = 'oblako-rau-mock-session';
const TOKEN_KEY = 'oblako-rau-mock-token';

function getSessionId() {
  let id = localStorage.getItem(SESSION_KEY);
  if (!id) {
    id = globalThis.crypto?.randomUUID?.() || 'guest-' + Date.now().toString(36) + Math.random().toString(36).slice(2);
    localStorage.setItem(SESSION_KEY, id);
  }
  return id;
}

export function setApiToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export function getApiToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export async function apiRequest(path, options = {}) {
  const headers = new Headers(options.headers || {});
  headers.set('Accept', 'application/json');
  headers.set('X-Session-Id', getSessionId());
  const token = getApiToken();
  if (token) headers.set('Authorization', 'Bearer ' + token);
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');
  const response = await fetch('/api' + path, {
    ...options,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.error || 'Ошибка mock API');
    error.status = response.status;
    error.field = result.field;
    throw error;
  }
  return result;
}

export const mockApi = {
  health: () => apiRequest('/health'),
  products: (params = {}) => apiRequest('/products?' + new URLSearchParams(params)),
  product: (id) => apiRequest('/products/' + encodeURIComponent(id)),
  categories: () => apiRequest('/categories'),
  getCart: () => apiRequest('/cart'),
  saveCart: (items) => apiRequest('/cart', { method: 'PUT', body: { items } }),
  clearCart: () => apiRequest('/cart', { method: 'DELETE' }),
  getFavorites: () => apiRequest('/favorites'),
  saveFavorites: (items) => apiRequest('/favorites', { method: 'PUT', body: { items } }),
  register: async (data) => {
    const result = await apiRequest('/auth/register', { method: 'POST', body: data });
    setApiToken(result.token);
    return result;
  },
  login: async (data) => {
    const result = await apiRequest('/auth/login', { method: 'POST', body: data });
    setApiToken(result.token);
    return result;
  },
  logout: async () => {
    try { await apiRequest('/auth/logout', { method: 'POST', body: {} }); }
    finally { setApiToken(''); }
  },
  me: () => apiRequest('/me'),
  updateProfile: (data) => apiRequest('/me', { method: 'PATCH', body: data }),
  createOrder: (customer) => apiRequest('/orders', { method: 'POST', body: { customer } }),
  orders: () => apiRequest('/orders'),
  order: (id) => apiRequest('/orders/' + encodeURIComponent(id)),
  updateOrderPayment: (id, payment) => apiRequest('/orders/' + encodeURIComponent(id) + '/payment', { method: 'PATCH', body: { payment } }),
  cancelOrder: (id, reason) => apiRequest('/orders/' + encodeURIComponent(id) + '/cancel', { method: 'PATCH', body: { reason } }),
  subscribe: (data) => apiRequest('/subscriptions', { method: 'POST', body: data }),
  submitReview: (data) => apiRequest('/reviews', { method: 'POST', body: data }),
  contact: (data) => apiRequest('/contact', { method: 'POST', body: data }),
};
