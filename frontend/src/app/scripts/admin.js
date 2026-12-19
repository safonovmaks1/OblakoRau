import '../../styles/pages/admin.scss';
const TOKEN_KEY = 'oblako-rau-admin-token';
const PRODUCTION_API = import.meta.env.VITE_API_MODE === 'production';
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\\/+$/, '');
document.title = 'AUREL — Панель управления';
const root = document.querySelector('#admin-root');
const loginView = document.querySelector('#admin-login');
const shell = document.querySelector('#admin-shell');
const content = document.querySelector('#admin-content');
const dialog = document.querySelector('#admin-dialog');
const dialogContent = document.querySelector('#admin-dialog-content');
const toast = document.querySelector('#admin-toast');
let token = sessionStorage.getItem(TOKEN_KEY) || '';
let activePage = 'overview';
let cache = {};
let toastTimer;

const money = (value) => new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(Number(value) || 0);
const date = (value) => value ? new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : '—';
const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const statusNames = { pending: 'Новый', new: 'Новый', processing: 'В работе', shipped: 'Отправлен', completed: 'Завершён', canceled: 'Отменён', refunded: 'Возврат', unpaid: 'Не оплачен', paid: 'Оплачен', moderation: 'На модерации', published: 'Опубликован', rejected: 'Отклонён', in_progress: 'В работе', resolved: 'Решено', spam: 'Спам' };
const statusClass = (status) => ['completed', 'published', 'paid', 'resolved'].includes(status) ? 'success' : ['canceled', 'rejected', 'spam', 'refunded'].includes(status) ? 'danger' : 'warning';

async function api(path, options = {}) {
  const headers = { Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}), ...options.headers };
  const url = PRODUCTION_API ? API_BASE_URL + '/api/v1' + path : '/api' + path;
  const response = await fetch(url, { ...options, credentials: PRODUCTION_API ? 'include' : 'same-origin', headers, body: options.body ? JSON.stringify(options.body) : undefined });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) { if (response.status === 401 && !path.includes('/login')) logout(false); throw new Error(result.error?.message || result.error || 'Не удалось выполнить запрос'); }
  return result;
}
function notify(message, error = false) { toast.textContent = message; toast.classList.toggle('is-error', error); toast.classList.add('is-visible'); clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 2800); }
function setAuth(isAuth) { loginView.hidden = isAuth; shell.hidden = !isAuth; }
async function login(email, password) {
  const result = await api('/admin/login', { method: 'POST', body: { email, password } });
  token = result.token; sessionStorage.setItem(TOKEN_KEY, token); setAuth(true); await navigate('overview');
}
async function logout(callApi = true) { if (callApi && token) { try { await api('/admin/logout', { method: 'POST', body: {} }); } catch {} } token = ''; sessionStorage.removeItem(TOKEN_KEY); cache = {}; setAuth(false); }
function heading(title, description, action = '') { return `<div class="admin-page-heading"><div><p class="admin-eyebrow">УПРАВЛЕНИЕ МАГАЗИНОМ</p><h1>${title}</h1><p class="admin-muted">${description}</p></div>${action}</div>`; }
function statCard(label, value, note, icon) { return `<article class="admin-stat"><div class="admin-stat__top"><span>${label}</span><i>${icon}</i></div><strong>${value}</strong><small>${note}</small></article>`; }
function badge(status) { return `<span class="admin-status admin-status--${statusClass(status)}">${statusNames[status] || status || '—'}</span>`; }
function empty(title, text) { return `<div class="admin-empty"><span>◇</span><b>${title}</b><p>${text}</p></div>`; }
function table(headers, rows) { return `<div class="admin-table-wrap"><table class="admin-table"><thead><tr>${headers.map((item) => `<th>${item}</th>`).join('')}</tr></thead><tbody>${rows || ''}</tbody></table></div>`; }

async function navigate(page) {
  activePage = page;
  document.querySelectorAll('#admin-nav [data-page]').forEach((button) => button.classList.toggle('is-active', button.dataset.page === page));
  document.querySelector('#admin-current-section').textContent = ({ overview: 'Обзор', products: 'Товары', orders: 'Заказы', customers: 'Покупатели', reviews: 'Отзывы', messages: 'Обращения', subscriptions: 'Подписки', settings: 'Настройки' })[page] || 'Обзор';
  document.querySelector('#admin-sidebar').classList.remove('is-open');
  content.innerHTML = '<div class="admin-loading">Загружаем данные…</div>';
  try {
    if (page === 'overview') await renderOverview();
    if (page === 'products') await renderProducts();
    if (page === 'orders') await renderOrders();
    if (page === 'customers') await renderCustomers();
    if (page === 'reviews') await renderReviews();
    if (page === 'messages') await renderMessages();
    if (page === 'subscriptions') await renderSubscriptions();
    if (page === 'settings') await renderSettings();
  } catch (error) { content.innerHTML = empty('Не удалось загрузить раздел', escapeHtml(error.message)); }
}
async function renderOverview() {
  const data = await api('/admin/overview'); const s = data.stats;
  const orderRows = data.recentOrders.map((order) => `<tr><td><b>${escapeHtml(order.number)}</b><small>${date(order.createdAt)}</small></td><td>${escapeHtml(order.customer?.name || 'Гость')}</td><td>${money(order.total)}</td><td>${badge(order.status)}</td><td><button class="admin-link" data-go="orders">Открыть</button></td></tr>`).join('');
  const stockRows = data.lowStock.slice(0, 6).map((item) => `<tr><td><b>${escapeHtml(item.title)}</b><small>${escapeHtml(item.sku)}</small></td><td>${escapeHtml(item.variant)}</td><td><span class="admin-stock ${item.stock === 0 ? 'is-empty' : ''}">${item.stock} шт.</span></td></tr>`).join('');
  content.innerHTML = heading('Обзор магазина', 'Ключевые показатели и последние события.') + `<div class="admin-stats-grid">${statCard('Оборот', money(s.revenue), 'По активным заказам', '₽')}${statCard('Заказы', s.orders, s.pendingOrders + ' требуют внимания', '▤')}${statCard('Покупатели', s.customers, 'Зарегистрированные аккаунты', '♙')}${statCard('Товары', s.products, data.lowStock.length + ' позиций с низким остатком', '▦')}</div><div class="admin-dashboard-grid"><section class="admin-panel admin-panel--wide"><div class="admin-panel__heading"><div><h2>Последние заказы</h2><p>Недавняя активность магазина</p></div><button class="admin-button admin-button--light" data-go="orders">Все заказы →</button></div>${orderRows ? table(['Заказ','Покупатель','Сумма','Статус',''], orderRows) : empty('Заказов пока нет','Новые заказы появятся здесь.')}</section><section class="admin-panel"><div class="admin-panel__heading"><div><h2>Низкий остаток</h2><p>Требуют пополнения</p></div><span class="admin-count">${data.lowStock.length}</span></div>${stockRows ? table(['Товар','Вариант','Остаток'], stockRows) : empty('Всё в порядке','Нет товаров с критичным остатком.')}</section></div><div class="admin-quick-links"><button data-go="products">＋ Добавить товар</button><button data-go="reviews">☆ Проверить отзывы (${s.moderation})</button><button data-go="messages">✉ Новые обращения (${s.newMessages})</button></div>`;
  document.querySelector('#nav-reviews-count').textContent = s.moderation || ''; document.querySelector('#nav-messages-count').textContent = s.newMessages || '';
}
async function renderProducts() {
  const data = await api('/admin/products'); cache.products = data.items;
  const action = '<button class="admin-button admin-button--primary" data-action="product-new">＋ Новый товар</button>';
  const rows = data.items.map((item) => `<tr><td><div class="admin-product-cell"><img src="${escapeHtml(item.image)}" alt=""><div><b>${escapeHtml(item.title)}</b><small>${escapeHtml(item.sku)}</small></div></div></td><td>${escapeHtml(item.brand || '—')}</td><td><b>${money(item.price)}</b></td><td>${item.variants.reduce((sum, variant) => sum + Number(variant.stock || 0), 0)} шт.</td><td>${badge(item.isActive === false ? 'canceled' : 'published')}</td><td><button class="admin-icon-button" data-edit-product="${escapeHtml(item.id)}" aria-label="Редактировать">✎</button><button class="admin-icon-button is-danger" data-delete-product="${escapeHtml(item.id)}" aria-label="Удалить">×</button></td></tr>`).join('');
  content.innerHTML = heading('Товары', 'Каталог, цены, варианты и складские остатки.', action) + `<section class="admin-panel"><div class="admin-toolbar"><label class="admin-search">⌕ <input id="product-search" placeholder="Поиск по названию или артикулу"></label><span class="admin-muted">${data.items.length} товаров</span></div>${rows ? table(['Товар','Бренд','Цена','На складе','Статус','Действия'], rows) : empty('Каталог пуст','Добавьте первый товар.')}</section>`;
}
function productForm(item = {}) {
  const variants = (item.variants || [{ label: 'Единый размер', stock: 0 }]).map((v) => `${v.label}:${v.stock}`).join('\n');
  dialogContent.innerHTML = `<p class="admin-eyebrow">КАТАЛОГ</p><h2>${item.id ? 'Редактировать товар' : 'Новый товар'}</h2><form id="product-form" class="admin-form"><div class="admin-form-grid"><label class="span-2">Название<input name="title" value="${escapeHtml(item.title || '')}" required></label><label>Артикул<input name="sku" value="${escapeHtml(item.sku || '')}" required></label><label>Бренд<input name="brand" value="${escapeHtml(item.brand || '')}"></label><label>Цена, ₽<input name="price" type="number" min="0" step="1" value="${item.price ?? ''}" required></label><label>Старая цена, ₽<input name="oldPrice" type="number" min="0" value="${item.oldPrice || ''}"></label><label>Категория<input name="category" value="${escapeHtml(item.category || 'accessories')}"></label><label>Материал<input name="material" value="${escapeHtml(item.material || '')}"></label><label class="span-2">Изображение (путь или URL)<input name="image" value="${escapeHtml(item.image || '/images/catalog/accessories.jpg')}"></label><label class="span-2">Описание<textarea name="description" rows="3">${escapeHtml(item.description || '')}</textarea></label><label class="span-2">Варианты и остатки <small>Одна строка на вариант: Размер M:5</small><textarea name="variants" rows="4" required>${escapeHtml(variants)}</textarea></label><label class="admin-check span-2"><input name="isActive" type="checkbox" ${item.isActive === false ? '' : 'checked'}> Товар доступен в каталоге</label></div><div class="admin-form-actions"><button type="button" class="admin-button admin-button--light" data-dialog-close>Отмена</button><button class="admin-button admin-button--primary" type="submit">Сохранить товар</button></div></form>`;
  dialog.dataset.editId = item.id || ''; dialog.showModal();
}
async function renderOrders() {
  const data = await api('/admin/orders'); cache.orders = data.items;
  const rows = data.items.map((order) => `<tr><td><b>${escapeHtml(order.number)}</b><small>${date(order.createdAt)}</small></td><td><b>${escapeHtml(order.customer?.name || 'Гость')}</b><small>${escapeHtml(order.customer?.email || '')}</small></td><td>${order.items?.length || 0} поз.</td><td><b>${money(order.total)}</b></td><td><select class="admin-status-select" data-order-status="${escapeHtml(order.number)}">${['pending','processing','shipped','completed','canceled','refunded'].map((status) => `<option value="${status}" ${order.status === status ? 'selected' : ''}>${statusNames[status]}</option>`).join('')}</select></td><td>${badge(order.paymentStatus)}</td></tr>`).join('');
  content.innerHTML = heading('Заказы', 'Обрабатывайте покупки, меняйте статусы и отслеживайте оплату.') + `<section class="admin-panel"><div class="admin-toolbar"><label class="admin-search">⌕ <input id="order-search" placeholder="Номер, имя или e-mail"></label><span class="admin-muted">${data.items.length} заказов</span></div>${rows ? table(['Заказ','Покупатель','Состав','Сумма','Статус заказа','Оплата'], rows) : empty('Заказов пока нет','Заказы покупателей появятся в этом разделе.')}</section>`;
}
async function renderCustomers() {
  const data = await api('/admin/customers'); const rows = data.items.map((user) => `<tr><td><b>${escapeHtml(user.name)}</b><small>${date(user.createdAt)}</small></td><td>${escapeHtml(user.email)}</td><td>${escapeHtml(user.phone || '—')}</td><td>${user.ordersCount}</td><td><b>${money(user.totalSpent)}</b></td></tr>`).join('');
  content.innerHTML = heading('Покупатели', 'База зарегистрированных клиентов и история покупок.') + `<section class="admin-panel"><div class="admin-toolbar"><label class="admin-search">⌕ <input id="customer-search" placeholder="Поиск покупателя"></label><span class="admin-muted">${data.items.length} покупателей</span></div>${rows ? table(['Покупатель','E-mail','Телефон','Заказы','Сумма покупок'], rows) : empty('Покупателей пока нет','После регистрации клиенты появятся здесь.')}</section>`;
}
async function renderReviews() {
  const data = await api('/admin/reviews'); const rows = data.items.map((item) => `<tr><td><b>${escapeHtml(item.name)}</b><small>${date(item.createdAt)}</small></td><td><span class="admin-stars">${'★'.repeat(item.rating || 5)}</span></td><td class="admin-review-text">${escapeHtml(item.text)}</td><td>${badge(item.status)}</td><td><button class="admin-icon-button" data-review-status="published" data-id="${item.id}" title="Опубликовать">✓</button><button class="admin-icon-button is-danger" data-review-status="rejected" data-id="${item.id}" title="Отклонить">×</button></td></tr>`).join('');
  content.innerHTML = heading('Отзывы', 'Модерация отзывов покупателей перед публикацией.') + `<section class="admin-panel">${rows ? table(['Автор','Оценка','Отзыв','Статус','Решение'], rows) : empty('Отзывов пока нет','Новые отзывы будут ждать модерации здесь.')}</section>`;
}
async function renderMessages() {
  const data = await api('/admin/messages'); const rows = data.items.map((item) => `<tr><td><b>${escapeHtml(item.name)}</b><small>${date(item.createdAt)}</small></td><td>${escapeHtml(item.phone || item.email || '—')}</td><td class="admin-review-text">${escapeHtml(item.message)}</td><td><select class="admin-status-select" data-message-status="${item.id}">${['new','in_progress','resolved','spam'].map((s) => `<option value="${s}" ${item.status === s ? 'selected' : ''}>${statusNames[s]}</option>`).join('')}</select></td></tr>`).join('');
  content.innerHTML = heading('Обращения', 'Вопросы, заявки и сообщения из форм сайта.') + `<section class="admin-panel">${rows ? table(['Контакт','Телефон / e-mail','Сообщение','Статус'], rows) : empty('Обращений пока нет','Заявки с сайта появятся в этом разделе.')}</section>`;
}
async function renderSubscriptions() {
  const data = await api('/admin/subscriptions'); const rows = data.items.map((item) => `<tr><td><b>${escapeHtml(item.email)}</b></td><td>${escapeHtml(item.format || 'all')}</td><td>${item.news ? 'Да' : 'Нет'}</td><td>${date(item.createdAt)}</td><td><button class="admin-icon-button is-danger" data-delete-subscription="${item.id}" aria-label="Удалить">×</button></td></tr>`).join('');
  content.innerHTML = heading('Подписки', 'Список адресов, подписанных на новости магазина.') + `<section class="admin-panel">${rows ? table(['E-mail','Формат','Новости','Дата подписки',''], rows) : empty('Подписок пока нет','Новые подписчики появятся здесь.')}</section>`;
}
async function renderSettings() {
  const { settings } = await api('/admin/settings');
  content.innerHTML = heading('Настройки', 'Основные параметры магазина и уведомления.') + `<section class="admin-panel admin-settings"><form id="settings-form" class="admin-form"><div class="admin-form-grid"><label class="span-2">Название магазина<input name="storeName" value="${escapeHtml(settings.storeName)}" required></label><label>E-mail магазина<input name="email" type="email" value="${escapeHtml(settings.email)}"></label><label>Телефон<input name="phone" value="${escapeHtml(settings.phone)}"></label><label>Валюта<input value="Российский рубль (₽)" disabled></label><label>Порог низкого остатка<input name="lowStockThreshold" type="number" min="0" value="${settings.lowStockThreshold}"></label></div><div class="admin-form-actions"><button class="admin-button admin-button--primary">Сохранить настройки</button></div></form><div class="admin-warning"><b>Режим демонстрации</b><p>Данные сохраняются в локальном JSON-файле Vite. Для публичного запуска необходимы production-база данных, серверная авторизация, роли и журнал аудита.</p></div></section>`;
}

document.querySelector('#admin-login-form').addEventListener('submit', async (event) => {
  event.preventDefault(); const form = new FormData(event.currentTarget); const error = document.querySelector('#admin-login-error'); error.textContent = '';
  try { await login(form.get('email'), form.get('password')); } catch (err) { error.textContent = err.message; }
});
document.querySelector('#admin-logout').addEventListener('click', () => logout());
document.querySelector('#admin-nav').addEventListener('click', (event) => { const button = event.target.closest('[data-page]'); if (button) navigate(button.dataset.page); });
document.querySelector('#admin-menu-toggle').addEventListener('click', () => document.querySelector('#admin-sidebar').classList.toggle('is-open'));
content.addEventListener('click', async (event) => {
  const go = event.target.closest('[data-go]'); if (go) return navigate(go.dataset.go);
  if (event.target.closest('[data-action="product-new"]')) return productForm();
  if (event.target.closest('[data-dialog-close]')) return dialog.close();
  const edit = event.target.closest('[data-edit-product]'); if (edit) return productForm(cache.products.find((item) => item.id === edit.dataset.editProduct));
  const remove = event.target.closest('[data-delete-product]'); if (remove && confirm('Удалить товар? Если он уже есть в заказах, товар будет архивирован.')) { try { await api('/admin/products/' + encodeURIComponent(remove.dataset.deleteProduct), { method: 'DELETE' }); notify('Товар удалён или архивирован'); await renderProducts(); } catch (err) { notify(err.message, true); } }
  const review = event.target.closest('[data-review-status]'); if (review) { try { await api('/admin/reviews/' + encodeURIComponent(review.dataset.id), { method: 'PATCH', body: { status: review.dataset.reviewStatus } }); notify('Статус отзыва обновлён'); await renderReviews(); } catch (err) { notify(err.message, true); } }
  const subscription = event.target.closest('[data-delete-subscription]'); if (subscription && confirm('Удалить подписчика?')) { try { await api('/admin/subscriptions/' + subscription.dataset.deleteSubscription, { method: 'DELETE' }); notify('Подписчик удалён'); await renderSubscriptions(); } catch (err) { notify(err.message, true); } }
});
dialog.addEventListener('submit', async (event) => {
  if (event.target.id !== 'product-form') return;
  event.preventDefault(); const form = new FormData(event.target);
  const variants = String(form.get('variants')).split('\n').map((line) => { const [label, stock] = line.split(':'); return { label: label.trim(), stock: Number(stock) || 0 }; }).filter((item) => item.label);
  const body = Object.fromEntries(['title','sku','brand','price','oldPrice','category','material','image','description'].map((key) => [key, form.get(key)]));
  body.price = Number(body.price); body.oldPrice = Number(body.oldPrice) || 0; body.variants = variants; body.isActive = form.has('isActive');
  try { await api('/admin/products' + (dialog.dataset.editId ? '/' + encodeURIComponent(dialog.dataset.editId) : ''), { method: dialog.dataset.editId ? 'PATCH' : 'POST', body }); dialog.close(); notify('Товар сохранён'); await renderProducts(); } catch (err) { notify(err.message, true); }
});
content.addEventListener('change', async (event) => {
  const order = event.target.closest('[data-order-status]'); const message = event.target.closest('[data-message-status]');
  try {
    if (order) { await api('/admin/orders/' + encodeURIComponent(order.dataset.orderStatus), { method: 'PATCH', body: { status: order.value } }); notify('Статус заказа обновлён'); }
    if (message) { await api('/admin/messages/' + encodeURIComponent(message.dataset.messageStatus), { method: 'PATCH', body: { status: message.value } }); notify('Статус обращения обновлён'); }
  } catch (err) { notify(err.message, true); await navigate(activePage); }
});
content.addEventListener('input', (event) => {
  const input = event.target; const selector = input.id === 'product-search' ? '.admin-table tbody tr' : input.id === 'order-search' ? '.admin-table tbody tr' : input.id === 'customer-search' ? '.admin-table tbody tr' : null;
  if (!selector) return;
  const query = input.value.toLocaleLowerCase('ru'); content.querySelectorAll(selector).forEach((row) => row.hidden = !row.textContent.toLocaleLowerCase('ru').includes(query));
});
content.addEventListener('submit', async (event) => {
  if (event.target.id !== 'settings-form') return;
  event.preventDefault(); const form = new FormData(event.target);
  try { await api('/admin/settings', { method: 'PUT', body: { storeName: form.get('storeName'), email: form.get('email'), phone: form.get('phone'), lowStockThreshold: Number(form.get('lowStockThreshold')) } }); notify('Настройки сохранены'); } catch (err) { notify(err.message, true); }
});
dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
if (token) { setAuth(true); navigate('overview').catch(() => logout(false)); } else setAuth(false);
