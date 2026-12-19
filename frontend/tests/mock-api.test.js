import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';

test('Mock API supports the main shop lifecycle', { timeout: 60000 }, async () => {
  const originalCwd = process.cwd();
  const dataDir = await mkdtemp(resolve(tmpdir(), 'oblako-rau-api-'));
  let server;

  try {
    process.chdir(dataDir);
    const { createServer } = await import('vite');
    server = await createServer({
      configFile: resolve(originalCwd, 'vite.config.js'),
      root: originalCwd,
      logLevel: 'silent',
      server: { host: '127.0.0.1', port: 0, strictPort: false },
    });
    await server.listen();
    const address = server.httpServer.address();
    const base = `http://127.0.0.1:${address.port}`;
    const headers = { 'Content-Type': 'application/json', 'X-Session-Id': 'integration-test' };

    const request = async (path, options = {}) => {
      const response = await fetch(base + path, {
        ...options,
        headers: { ...headers, ...(options.headers || {}) },
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
      });
      const payload = await response.json();
      return { status: response.status, payload };
    };

    const health = await request('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.payload.mode, 'mock');

    const catalog = await request('/api/products');
    assert.ok(catalog.payload.items.length > 0);
    const product = catalog.payload.items[0];
    const variant = product.variants[0];

    const registration = await request('/api/auth/register', {
      method: 'POST',
      body: { name: 'Тестовый покупатель', email: 'mock-api@example.test', phone: '+70000000000', password: 'test-password-123' },
    });
    assert.equal(registration.status, 201);
    const authHeaders = { Authorization: 'Bearer ' + registration.payload.token };

    const cart = await request('/api/cart', {
      method: 'PUT',
      headers: authHeaders,
      body: { items: [{ productId: product.id, variantId: variant.id, quantity: 2 }] },
    });
    assert.equal(cart.status, 200);
    assert.equal(cart.payload.itemCount, 2);

    const favorites = await request('/api/favorites', {
      method: 'PUT',
      headers: authHeaders,
      body: { items: [product.id] },
    });
    assert.deepEqual(favorites.payload.items, [product.id]);

    const orderResult = await request('/api/orders', {
      method: 'POST',
      headers: authHeaders,
      body: { customer: {
        name: 'Тестовый покупатель', email: 'mock-api@example.test', phone: '+70000000000',
        city: 'Москва', address: 'Тестовая улица, 1', delivery: 'Самовывоз', payment: 'Наличные', consent: true,
      } },
    });
    assert.equal(orderResult.status, 201);
    const order = orderResult.payload.order;
    assert.equal(order.status, 'pending');
    assert.equal(order.total, product.price * 2);

    const orders = await request('/api/orders', { headers: authHeaders });
    assert.equal(orders.payload.items.length, 1);

    const payment = await request('/api/orders/' + order.number + '/payment', {
      method: 'PATCH', headers: authHeaders, body: { payment: 'Карта при получении' },
    });
    assert.equal(payment.payload.order.customer.payment, 'Карта при получении');

    const canceled = await request('/api/orders/' + order.number + '/cancel', {
      method: 'PATCH', headers: authHeaders, body: { reason: 'Тест отмены' },
    });
    assert.equal(canceled.payload.order.status, 'canceled');

    const restored = await request('/api/products/' + product.id);
    assert.equal(restored.payload.item.variants[0].stock, variant.stock);

    const review = await request('/api/reviews', {
      method: 'POST', body: { name: 'Покупатель', rating: 5, text: 'Тестовый отзыв для проверки API' },
    });
    assert.equal(review.status, 201);

    const contact = await request('/api/contact', {
      method: 'POST', body: { name: 'Покупатель', phone: '+70000000000', message: 'Тестовое сообщение' },
    });
    assert.equal(contact.status, 201);

    const subscription = await request('/api/subscriptions', {
      method: 'POST', body: { email: 'news@example.test', news: true, format: 'html' },
    });
    assert.equal(subscription.status, 201);

    const adminLogin = await request('/api/admin/login', { method: 'POST', body: { email: 'admin@demo.local', password: 'admin123' } });
    assert.equal(adminLogin.status, 200);
    const adminHeaders = { Authorization: 'Bearer ' + adminLogin.payload.token };
    const overview = await request('/api/admin/overview', { headers: adminHeaders });
    assert.equal(overview.status, 200);
    assert.ok(overview.payload.stats.products > 0);
    const adminProducts = await request('/api/admin/products', { headers: adminHeaders });
    assert.ok(adminProducts.payload.items.length > 0);
    const createdProduct = await request('/api/admin/products', { method: 'POST', headers: adminHeaders, body: { title: 'Тестовый товар админки', sku: 'ADMIN-TEST', price: 1234, variants: [{ label: 'M', stock: 3 }] } });
    assert.equal(createdProduct.status, 201);
    const updatedProduct = await request('/api/admin/products/' + createdProduct.payload.item.id, { method: 'PATCH', headers: adminHeaders, body: { price: 1500 } });
    assert.equal(updatedProduct.payload.item.price, 1500);
    const customers = await request('/api/admin/customers', { headers: adminHeaders });
    assert.equal(customers.status, 200);
    const adminReviews = await request('/api/admin/reviews', { headers: adminHeaders });
    assert.equal(adminReviews.status, 200);
    const settings = await request('/api/admin/settings', { headers: adminHeaders });
    assert.equal(settings.status, 200);
    const deniedAdmin = await request('/api/admin/orders');
    assert.equal(deniedAdmin.status, 401);

    const logout = await request('/api/auth/logout', { method: 'POST', headers: authHeaders, body: {} });
    assert.equal(logout.status, 200);
    const unauthorized = await request('/api/me');
    assert.equal(unauthorized.status, 401);

    const login = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'mock-api@example.test', password: 'test-password-123' },
    });
    assert.equal(login.status, 200);
    const authenticated = await request('/api/me', {
      headers: { Authorization: 'Bearer ' + login.payload.token },
    });
    assert.equal(authenticated.payload.user.email, 'mock-api@example.test');
  } finally {
    if (server) await server.close();
    process.chdir(originalCwd);
    await rm(dataDir, { recursive: true, force: true });
  }
});
