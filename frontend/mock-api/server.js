import { randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { products as seedProducts, categories } from '../src/data/products.js';

const DATA_DIR = resolve(process.cwd(), '.mock-data');
const DB_FILE = resolve(DATA_DIR, 'database.json');
const clone = (value) => JSON.parse(JSON.stringify(value));
let database;
let databasePromise;
let writeQueue = Promise.resolve();

function createSeed() {
  return {
    products: clone(seedProducts),
    categories: clone(categories),
    users: [],
    sessions: {},
    carts: {},
    favorites: {},
    orders: [],
    subscriptions: [],
    reviews: [],
    messages: [],
    counters: { order: 100001 },
  };
}

async function loadDatabase() {
  if (database) return;
  if (databasePromise) return databasePromise;
  databasePromise = (async () => {
    await mkdir(DATA_DIR, { recursive: true });
    try {
      database = JSON.parse(await readFile(DB_FILE, 'utf8'));
    } catch {
      database = createSeed();
      await persist();
    }
    for (const [key, value] of Object.entries(createSeed())) {
      if (database[key] === undefined) database[key] = value;
    }
  })();
  return databasePromise;
}

function persist() {
  writeQueue = writeQueue.then(() => writeFile(DB_FILE, JSON.stringify(database, null, 2)));
  return writeQueue;
}

function send(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 1024 * 1024) throw Object.assign(new Error('Тело запроса слишком большое'), { status: 413 });
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw Object.assign(new Error('Некорректный JSON'), { status: 400 }); }
}

function sessionContext(req) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const userId = token && database.sessions[token];
  const guestId = String(req.headers['x-session-id'] || 'oblako-guest').slice(0, 100);
  return { owner: userId || 'guest:' + guestId, userId: userId || null };
}

function requireUser(context) {
  if (!context.userId) throw Object.assign(new Error('Требуется авторизация'), { status: 401 });
  const user = database.users.find((item) => item.id === context.userId);
  if (!user) throw Object.assign(new Error('Пользователь не найден'), { status: 401 });
  return user;
}

function publicUser(user) {
  const { passwordHash, ...safe } = user;
  return safe;
}

function hashPassword(password) {
  return scryptSync(password, 'oblako-rau-mock-salt', 32).toString('hex');
}

function getCart(owner) {
  return database.carts[owner] || { items: [] };
}

function enrichCart(owner) {
  const cart = getCart(owner);
  const items = cart.items.map((entry) => {
    const product = database.products.find((item) => item.id === entry.productId);
    const variant = product?.variants.find((item) => item.id === entry.variantId);
    if (!product || !variant) return null;
    return { ...entry, product: { id: product.id, title: product.title, brand: product.brand, sku: product.sku, image: product.image, price: product.price }, variant: { ...variant }, lineTotal: product.price * entry.quantity };
  }).filter(Boolean);
  return { items, itemCount: items.reduce((sum, item) => sum + item.quantity, 0), subtotal: items.reduce((sum, item) => sum + item.lineTotal, 0) };
}

function apiPlugin() {
  return {
    name: 'oblako-rau-mock-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next();
        try {
          await loadDatabase();
          const url = new URL(req.url, 'http://localhost');
          const path = url.pathname.replace(/\/$/, '') || '/';
          const method = req.method || 'GET';
          const context = sessionContext(req);
          const body = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) ? await readBody(req) : {};

          if (method === 'GET' && path === '/api/health') return send(res, 200, { ok: true, service: 'oblako-rau-mock-api', mode: 'mock', persisted: true });
          if (method === 'GET' && path === '/api/products') {
            let items = database.products;
            const q = (url.searchParams.get('q') || '').toLocaleLowerCase('ru');
            const category = url.searchParams.get('category');
            const brand = url.searchParams.get('brand');
            if (q) items = items.filter((item) => [item.title, item.brand, item.sku].some((value) => String(value || '').toLocaleLowerCase('ru').includes(q)));
            if (category && category !== 'all') items = items.filter((item) => item.category === category || item.subcategory === category);
            if (brand) items = items.filter((item) => item.brand === brand);
            return send(res, 200, { items, total: items.length });
          }
          if (method === 'GET' && path === '/api/categories') return send(res, 200, { items: database.categories });
          if (method === 'GET' && path.startsWith('/api/products/')) {
            const id = decodeURIComponent(path.split('/').pop());
            const item = database.products.find((product) => product.id === id);
            return item ? send(res, 200, { item }) : send(res, 404, { error: 'Товар не найден' });
          }

          if (method === 'GET' && path === '/api/cart') return send(res, 200, enrichCart(context.owner));
          if (method === 'PUT' && path === '/api/cart') {
            if (!Array.isArray(body.items)) return send(res, 400, { error: 'Ожидается массив items' });
            const normalized = [];
            for (const entry of body.items) {
              const product = database.products.find((item) => item.id === entry.productId);
              const variant = product?.variants.find((item) => item.id === entry.variantId);
              const quantity = Number(entry.quantity);
              if (!product || !variant || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > variant.stock) {
                return send(res, 409, { error: 'Товар, вариант или количество недоступны', productId: entry.productId });
              }
              const current = normalized.find((item) => item.productId === product.id && item.variantId === variant.id);
              if (current) current.quantity += quantity;
              else normalized.push({ productId: product.id, variantId: variant.id, quantity });
            }
            database.carts[context.owner] = { items: normalized };
            await persist();
            return send(res, 200, enrichCart(context.owner));
          }
          if (method === 'DELETE' && path === '/api/cart') {
            database.carts[context.owner] = { items: [] };
            await persist();
            return send(res, 200, enrichCart(context.owner));
          }

          if (method === 'GET' && path === '/api/favorites') return send(res, 200, { items: database.favorites[context.owner] || [] });
          if (method === 'PUT' && path === '/api/favorites') {
            if (!Array.isArray(body.items)) return send(res, 400, { error: 'Ожидается массив items' });
            database.favorites[context.owner] = [...new Set(body.items.filter((id) => database.products.some((product) => product.id === id)))];
            await persist();
            return send(res, 200, { items: database.favorites[context.owner] });
          }

          if (method === 'POST' && path === '/api/auth/register') {
            const email = String(body.email || '').trim().toLowerCase();
            const password = String(body.password || '');
            if (!email || password.length < 6 || !String(body.name || '').trim()) return send(res, 422, { error: 'Укажите имя, корректный e-mail и пароль не короче 6 символов' });
            if (database.users.some((user) => user.email === email)) return send(res, 409, { error: 'Пользователь с таким e-mail уже зарегистрирован' });
            const user = { id: randomUUID(), name: String(body.name).trim(), email, phone: String(body.phone || ''), passwordHash: hashPassword(password), createdAt: new Date().toISOString() };
            database.users.push(user);
            const token = randomUUID();
            database.sessions[token] = user.id;
            await persist();
            return send(res, 201, { token, user: publicUser(user) });
          }
          if (method === 'POST' && path === '/api/auth/login') {
            const email = String(body.email || '').trim().toLowerCase();
            const user = database.users.find((item) => item.email === email);
            const candidate = hashPassword(String(body.password || ''));
            const valid = user && timingSafeEqual(Buffer.from(user.passwordHash, 'hex'), Buffer.from(candidate, 'hex'));
            if (!valid) return send(res, 401, { error: 'Неверный e-mail или пароль' });
            const token = randomUUID();
            database.sessions[token] = user.id;
            await persist();
            return send(res, 200, { token, user: publicUser(user) });
          }
          if (method === 'POST' && path === '/api/auth/logout') {
            const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
            if (token) delete database.sessions[token];
            await persist();
            return send(res, 200, { ok: true });
          }
          if (method === 'GET' && path === '/api/me') return send(res, 200, { user: publicUser(requireUser(context)) });
          if (method === 'PATCH' && path === '/api/me') {
            const user = requireUser(context);
            for (const key of ['name', 'phone']) if (body[key] !== undefined) user[key] = String(body[key]).trim();
            if (body.email !== undefined) {
              const email = String(body.email).trim().toLowerCase();
              if (database.users.some((item) => item.id !== user.id && item.email === email)) return send(res, 409, { error: 'Этот e-mail уже используется' });
              user.email = email;
            }
            await persist();
            return send(res, 200, { user: publicUser(user) });
          }

          if (method === 'POST' && path === '/api/orders') {
            const cart = getCart(context.owner);
            if (!cart.items.length) return send(res, 409, { error: 'Корзина пуста' });
            const customer = body.customer || {};
            for (const key of ['name', 'email', 'phone', 'city', 'address', 'delivery', 'payment']) if (!String(customer[key] || '').trim()) return send(res, 422, { error: 'Заполните данные покупателя, доставки и оплаты', field: key });
            if (!customer.consent) return send(res, 422, { error: 'Необходимо подтвердить условия тестового заказа', field: 'consent' });
            const items = [];
            let total = 0;
            for (const entry of cart.items) {
              const product = database.products.find((item) => item.id === entry.productId);
              const variant = product?.variants.find((item) => item.id === entry.variantId);
              if (!product || !variant || variant.stock < entry.quantity) return send(res, 409, { error: 'Недостаточно товара на складе', productId: entry.productId });
              items.push({ productId: product.id, variantId: variant.id, title: product.title, sku: product.sku, image: product.image, variant: variant.label, price: product.price, quantity: entry.quantity, lineTotal: product.price * entry.quantity });
              total += product.price * entry.quantity;
            }
            const order = { id: randomUUID(), userId: context.userId, number: 'OR-' + String(database.counters.order++), createdAt: new Date().toISOString(), status: 'pending', paymentStatus: 'unpaid', customer, items, total, demo: true };
            database.orders.push(order);
            for (const entry of cart.items) {
              const product = database.products.find((item) => item.id === entry.productId);
              const variant = product?.variants.find((item) => item.id === entry.variantId);
              if (variant) variant.stock -= entry.quantity;
            }
            database.carts[context.owner] = { items: [] };
            await persist();
            return send(res, 201, { order });
          }
          if (method === 'GET' && path === '/api/orders') {
            requireUser(context);
            return send(res, 200, { items: database.orders.filter((order) => order.userId === context.userId || order.customer.email === database.users.find((user) => user.id === context.userId)?.email) });
          }
          if (method === 'GET' && path.startsWith('/api/orders/')) {
            requireUser(context);
            const id = decodeURIComponent(path.split('/').pop());
            const order = database.orders.find((item) => (item.id === id || item.number === id) && (item.userId === context.userId || item.customer.email === database.users.find((user) => user.id === context.userId)?.email));
            return order ? send(res, 200, { order }) : send(res, 404, { error: 'Заказ не найден' });
          }
          if (method === 'PATCH' && path.startsWith('/api/orders/') && path.endsWith('/payment')) {
            requireUser(context);
            const number = decodeURIComponent(path.split('/')[3]);
            const email = database.users.find((user) => user.id === context.userId)?.email;
            const order = database.orders.find((item) => item.number === number && item.customer.email === email);
            if (!order) return send(res, 404, { error: 'Заказ не найден' });
            if (order.status !== 'pending') return send(res, 409, { error: 'Способ оплаты нельзя изменить для этого заказа' });
            const payment = String(body.payment || '').trim();
            if (!payment) return send(res, 422, { error: 'Выберите способ оплаты' });
            order.customer.payment = payment;
            await persist();
            return send(res, 200, { order });
          }

          if (method === 'PATCH' && path.startsWith('/api/orders/') && path.endsWith('/cancel')) {
            requireUser(context);
            const number = decodeURIComponent(path.split('/')[3]);
            const order = database.orders.find((item) => item.number === number && item.customer.email === database.users.find((user) => user.id === context.userId)?.email);
            if (!order) return send(res, 404, { error: 'Заказ не найден' });
            if (order.status !== 'pending') return send(res, 409, { error: 'Этот заказ уже нельзя отменить' });
            order.status = 'canceled';
            for (const entry of order.items) {
              const product = database.products.find((item) => item.id === entry.productId);
              const variant = product?.variants.find((item) => item.id === entry.variantId);
              if (variant) variant.stock += entry.quantity;
            }
            order.cancelReason = String(body.reason || '');
            await persist();
            return send(res, 200, { order });
          }

          if (method === 'POST' && path === '/api/subscriptions') {
            const email = String(body.email || '').trim().toLowerCase();
            if (!email.includes('@')) return send(res, 422, { error: 'Укажите корректный e-mail' });
            const item = { id: randomUUID(), email, news: Boolean(body.news), format: String(body.format || 'all'), createdAt: new Date().toISOString() };
            database.subscriptions = database.subscriptions.filter((entry) => entry.email !== email);
            database.subscriptions.push(item);
            await persist();
            return send(res, 201, { item });
          }
          if (method === 'POST' && path === '/api/reviews') {
            const item = { id: randomUUID(), name: String(body.name || 'Покупатель'), email: String(body.email || ''), rating: Math.min(5, Math.max(1, Number(body.rating) || 5)), text: String(body.text || '').trim(), createdAt: new Date().toISOString(), status: 'moderation' };
            if (item.text.length < 5) return send(res, 422, { error: 'Отзыв должен содержать не менее 5 символов' });
            database.reviews.push(item);
            await persist();
            return send(res, 201, { message: 'Отзыв отправлен на модерацию', item });
          }
          if (method === 'POST' && path === '/api/contact') {
            const item = { id: randomUUID(), name: String(body.name || '').trim(), email: String(body.email || '').trim(), phone: String(body.phone || '').trim(), message: String(body.message || '').trim(), createdAt: new Date().toISOString(), status: 'new' };
            if (!item.name || !item.message) return send(res, 422, { error: 'Заполните имя и сообщение' });
            database.messages.push(item);
            await persist();
            return send(res, 201, { message: 'Сообщение сохранено в демо-базе' });
          }

          return send(res, 404, { error: 'API endpoint не найден', path, method });
        } catch (error) {
          return send(res, error.status || 500, { error: error.message || 'Внутренняя ошибка mock API' });
        }
      });
    },
  };
}

export default apiPlugin;
