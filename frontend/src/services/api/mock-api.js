import { categories as localCategories } from "../../data/products.js";

const SESSION_KEY = 'oblako-rau-mock-session';
const TOKEN_KEY = 'oblako-rau-mock-token';
const API_MODE = import.meta.env.VITE_API_MODE || 'demo';
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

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

const demoApi = {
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

async function productionRequest(path, options = {}) {
  const headers = new Headers(options.headers || {});
  headers.set('Accept', 'application/json');
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');
  const response = await fetch(API_BASE_URL + '/api/v1' + path, {
    ...options,
    credentials: 'include',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.error?.message || result.error || 'Ошибка API');
    error.status = response.status;
    error.code = result.error?.code;
    throw error;
  }
  return result;
}

function mapProduct(product) {
  return { ...product, oldPrice: product.oldPriceKopecks ? Number(product.oldPriceKopecks) / 100 : null };
}

function mapOrder(order) {
  if (!order) return order;
  return {
    ...order,
    number: String(order.number ?? order.order_number ?? order.orderNumber ?? ''),
    total: Number(order.total ?? (order.totalKopecks != null ? order.totalKopecks / 100 : 0)),
    status: order.status === 'completed' ? 'delivered' : order.status,
    customer: order.customer || {},
    items: Array.isArray(order.items) ? order.items : [],
  };
}

let fallbackOrderKey = "";

function getOrderIdempotencyKey() {
  try {
    let key = sessionStorage.getItem("aurel-order-idempotency");
    if (!key) {
      key = globalThis.crypto?.randomUUID?.() || "order-" + Date.now() + "-" + Math.random().toString(36).slice(2);
      sessionStorage.setItem("aurel-order-idempotency", key);
    }
    return key;
  } catch {
    if (!fallbackOrderKey) fallbackOrderKey = globalThis.crypto?.randomUUID?.() || "order-" + Date.now() + "-" + Math.random().toString(36).slice(2);
    return fallbackOrderKey;
  }
}

function clearOrderIdempotencyKey() {
  fallbackOrderKey = "";
  try { sessionStorage.removeItem("aurel-order-idempotency"); } catch {}
}

const productionApi = {
  health: () => productionRequest('/health'),
  products: async (params = {}) => {
    const result = await productionRequest('/products?' + new URLSearchParams({ limit: '100', ...params }));
    return { ...result, items: result.items.map(mapProduct) };
  },
  product: async (id) => {
    const result = await productionRequest('/products/' + encodeURIComponent(id));
    return { item: mapProduct(result.item) };
  },
  categories: async () => {
    const result = await productionRequest('/categories');
    return { items: result.items.map((item) => {
      const local = localCategories.find((category) => category.filter === item.slug);
      return { ...local, id: item.id, title: item.name, filter: item.slug, count: item.productCount ? item.productCount + ' товаров' : 'Каталог' };
    }) };
  },
  getCart: () => productionRequest('/cart'),
  saveCart: (items) => productionRequest('/cart', { method: 'PUT', body: { items } }),
  clearCart: () => productionRequest('/cart', { method: 'DELETE' }),
  getFavorites: async () => {
    try {
      const result = await productionRequest('/favorites');
      return { items: result.items.map((item) => item.id) };
    } catch (error) {
      if (error.status === 401) return { items: [] };
      throw error;
    }
  },
  saveFavorites: async (items) => {
    const session = await productionRequest('/auth/me');
    if (!session.customer) return { items };
    const current = await productionRequest('/favorites');
    const currentIds = current.items.map((item) => item.id);
    await Promise.all(currentIds.filter((id) => !items.includes(id)).map((id) => productionRequest('/favorites/' + encodeURIComponent(id), { method: 'DELETE' })));
    await Promise.all(items.filter((id) => !currentIds.includes(id)).map((productId) => productionRequest('/favorites', { method: 'POST', body: { productId } })));
    return { items };
  },
  register: async (data) => {
    const result = await productionRequest('/auth/register', { method: 'POST', body: { ...data, consent: data.agreement === 'on' || data.agreement === true } });
    return { user: result.customer };
  },
  login: async (data) => {
    const result = await productionRequest('/auth/login', { method: 'POST', body: data });
    return { user: result.customer };
  },
  logout: () => productionRequest('/auth/logout', { method: 'POST', body: {} }),
  me: async () => {
    const result = await productionRequest('/auth/me');
    return { user: result.customer };
  },
  updateProfile: async (data) => {
    const result = await productionRequest('/auth/me', { method: 'PATCH', body: { name: data.name, phone: data.phone, email: data.email } });
    return { user: result.customer };
  },
  createOrder: async (data) => {
    const address = [data.city, data.address, data.house, data.apartment].filter(Boolean).join(', ');
    const key = getOrderIdempotencyKey();
    const result = await productionRequest('/orders', {
      method: 'POST',
      headers: { 'Idempotency-Key': key },
      body: {
        customer: { name: data.name, email: data.email, phone: data.phone },
        delivery: { method: data.delivery || data.deliveryMethod || 'manual', address },
        consent: data.consent === 'on' || data.consent === true,
      },
    });
    const details = await productionRequest('/orders/' + encodeURIComponent(result.order.id));
    clearOrderIdempotencyKey();
    return { order: mapOrder(details.order) };
  },
  orders: async () => {
    const result = await productionRequest('/orders');
    return { items: result.items.map(mapOrder) };
  },
  order: async (id) => {
    const result = await productionRequest('/orders/' + encodeURIComponent(id));
    return { order: mapOrder(result.order) };
  },
  cancelOrder: async (id) => {
    await productionRequest('/orders/' + encodeURIComponent(id) + '/cancel', { method: 'POST', body: {} });
    return productionApi.order(id);
  },
  updateOrderPayment: async () => {
    throw new Error('Платёжный провайдер ещё не подключён. Изменение оплаты недоступно.');
  },
  subscribe: (data) => productionRequest('/subscriptions', { method: 'POST', body: { ...data, consent: data.agreement === 'on' || data.agreement === true } }),
  submitReview: (data) => productionRequest('/reviews', { method: 'POST', body: data }),
  contact: (data) => productionRequest('/contact', { method: 'POST', body: data }),
};

export const mockApi = API_MODE === 'production' ? productionApi : demoApi;
