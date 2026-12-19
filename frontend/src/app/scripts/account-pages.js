import { products, formatPrice } from '../../data/products.js';
import { validateForm } from './form-validation.js';
import { mockApi } from '../../services/api/mock-api.js';

const USER_KEY = 'oblako-rau-demo-user';
const ORDERS_KEY = 'oblako-rau-demo-orders';
const SUBSCRIPTION_KEY = 'oblako-rau-demo-subscription';

function read(key, fallback) {
	try { return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback; }
	catch { return fallback; }
}
function write(key, value) {
	try { localStorage.setItem(key, JSON.stringify(value)); return true; }
	catch { return false; }
}
function getUser() { return read(USER_KEY, null); }
function getOrders() { return read(ORDERS_KEY, []); }
function getProduct(id) { return products.find((item) => item.id === id); }
function message(form, text, error = false) {
	const node = form.querySelector('[data-form-message]');
	if (!node) return;
	node.textContent = text;
	node.classList.toggle('is-error', error);
	node.hidden = false;
}
function orderLabel(order) {
	const date = new Date(order.createdAt).toLocaleString('ru-RU', { dateStyle: 'medium', timeStyle: 'short' });
	return { date, count: order.items.reduce((sum, item) => sum + item.quantity, 0) };
}
function createOrderCard(order, app, details = true) {
	const meta = orderLabel(order);
	const card = document.createElement('article');
	const header = document.createElement('div');
	const title = document.createElement('h3');
	title.textContent = `Заказ № ${order.number}`;
	const date = document.createElement('p');
	date.textContent = `${meta.date} · ${meta.count} товар(ов) · ${formatPrice(order.total)}`;
	const status = document.createElement('span');
	status.className = 'account-order__status';
	status.textContent = order.status === 'delivered' ? 'Заказ доставлен ' + new Date(order.createdAt).toLocaleDateString('ru-RU') : order.status === 'canceled' ? 'Заказ отменён ' + new Date(order.createdAt).toLocaleDateString('ru-RU') : 'Ожидает обработки';
	header.append(title, date, status);

	const actions = document.createElement('div');
	actions.className = 'account-order__actions';
	if (details) {
		const link = document.createElement('a');
		link.className = 'button';
		link.href = `/order-details.html?id=${encodeURIComponent(order.number)}`;
		link.textContent = 'Подробнее о заказе';
		actions.append(link);
	}
	const repeat = document.createElement('button');
	repeat.type = 'button'; repeat.className = 'button button--inverse'; repeat.textContent = 'Повторить заказ';
	repeat.addEventListener('click', () => {
		let added = 0;
		order.items.forEach((item) => {
			const product = getProduct(item.productId);
			const variant = product?.variants.find((v) => v.id === item.variantId);
			if (!product || !variant) return;
			try { app.cart.addItem({ id: product.id, variantId: variant.id, stock: variant.stock }, item.quantity); added += item.quantity; } catch {}
		});
		repeat.textContent = added ? 'Добавлено в корзину' : 'Товары недоступны';
	});
	actions.append(repeat);

	if (order.status === 'pending') {
		card.className = 'order-card account-order';
		header.className = 'order-card__header account-order__header';
		title.className = 'order-card__title';
		const payment = document.createElement('section');
		payment.className = 'order-card__section';
		const paymentTitle = document.createElement('h4'); paymentTitle.className = 'order-card__subtitle'; paymentTitle.textContent = 'Оплата';
		const paymentText = document.createElement('p'); paymentText.className = 'order-card__text'; paymentText.textContent = order.customer?.payment || 'Способ оплаты не выбран';
		const paymentStatus = document.createElement('span'); paymentStatus.className = 'order-card__status'; paymentStatus.textContent = 'Не оплачено';
		const paymentActions = document.createElement('div'); paymentActions.className = 'order-card__payment-actions';
		const payButton = document.createElement('button'); payButton.type = 'button'; payButton.className = 'button button--sm'; payButton.textContent = 'Оплатить';
		const payMessage = document.createElement('p'); payMessage.className = 'order-card__payment-message'; payMessage.hidden = true; payMessage.textContent = 'Платёжный сервис не подключён. Оплата по этому заказу не выполнялась.';
		payButton.addEventListener('click', () => { payMessage.hidden = !payMessage.hidden; });
		const changeButton = document.createElement('button'); changeButton.type = 'button'; changeButton.className = 'text-button'; changeButton.textContent = 'Сменить способ оплаты';
		const changeWrap = document.createElement('div'); changeWrap.className = 'order-card__payment-change'; changeWrap.hidden = true;
		const select = document.createElement('select'); select.className = 'shop-select';
		['Наличные курьеру (демо)', 'Перевод на карту (демо)', 'Онлайн-оплата — не подключена'].forEach((value) => { const option = document.createElement('option'); option.value = value; option.textContent = value; select.append(option); });
		select.value = order.customer?.payment || select.options[0].value;
		const save = document.createElement('button'); save.type = 'button'; save.className = 'button button--inverse button--sm'; save.textContent = 'Сохранить';
		save.addEventListener('click', async () => {
			try {
				const result = await mockApi.updateOrderPayment(order.number, select.value);
				write(ORDERS_KEY, getOrders().map((item) => item.number === order.number ? result.order : item));
				paymentText.textContent = select.value;
				changeWrap.hidden = true;
				changeButton.textContent = 'Способ оплаты сохранён';
			} catch (error) {
				paymentText.textContent = error.message;
			}
		});
		changeButton.addEventListener('click', () => { changeWrap.hidden = !changeWrap.hidden; });
		changeWrap.append(select, save); paymentActions.append(payButton, changeButton, changeWrap, payMessage);
		payment.append(paymentTitle, paymentText, paymentStatus, paymentActions);
		const delivery = document.createElement('section');
		delivery.className = 'order-card__section';
		const deliveryTitle = document.createElement('h4'); deliveryTitle.className = 'order-card__subtitle'; deliveryTitle.textContent = 'Доставка';
		const deliveryText = document.createElement('p'); deliveryText.className = 'order-card__text'; deliveryText.textContent = [order.customer?.delivery, order.customer?.city, order.customer?.address].filter(Boolean).join(' · ') || 'Данные доставки не указаны';
		delivery.append(deliveryTitle, deliveryText);
		actions.className = 'order-card__footer account-order__actions';
		const cancel = document.createElement('a'); cancel.className = 'button button--inverse'; cancel.href = '/order-canceled.html?id=' + encodeURIComponent(order.number); cancel.textContent = 'Отменить заказ';
		actions.append(cancel);
		card.append(header, payment, delivery, actions);
	} else {
		card.className = 'history-item account-order';
		header.className = 'history-item__header account-order__header';
		title.className = 'history-item__title';
		status.className = 'history-item__status account-order__status';
		actions.className = 'history-item__footer account-order__actions';
		card.append(header, actions);
	}
	return card;
}

function renderOrders(app, status) {
	const root = document.querySelector('[data-orders-list]');
	if (!root) return;
	const orders = getOrders().filter((order) => status === 'all' || (status === 'history' ? ['delivered', 'canceled'].includes(order.status) : order.status === status));
	orders.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
	root.replaceChildren();
	const empty = document.querySelector('[data-orders-empty]');
	if (empty) empty.hidden = orders.length > 0;
	if (status === 'history') {
		[['delivered', 'Доставленные заказы'], ['canceled', 'Отменённые заказы']].forEach(([key, label]) => {
			const groupOrders = orders.filter((order) => order.status === key);
			if (!groupOrders.length) return;
			const group = document.createElement('section'); group.className = 'orders-group';
			const heading = document.createElement('h2'); heading.className = 'orders-group__title'; heading.textContent = label;
			const line = document.createElement('hr'); line.className = 'orders-group__line';
			group.append(heading, line); root.append(group);
			groupOrders.forEach((order) => root.append(createOrderCard(order, app)));
		});
		return;
	}
	if (status === 'pending' && orders.length) {
		const group = document.createElement('section'); group.className = 'orders-group';
		const heading = document.createElement('h2'); heading.className = 'orders-group__title'; heading.textContent = 'Заказы в обработке';
		const line = document.createElement('hr'); line.className = 'orders-group__line';
		group.append(heading, line); root.append(group);
	}
	orders.forEach((order) => root.append(createOrderCard(order, app)));
}
function renderOrderDetails(app) {
	const root = document.querySelector('[data-order-details]');
	if (!root) return;
	const number = new URLSearchParams(location.search).get('id');
	const order = getOrders().find((item) => item.number === number) || getOrders()[0];
	if (!order) { root.textContent = 'Заказы пока не оформлялись.'; return; }
	const title = document.querySelector('[data-order-number]');
	if (title) title.textContent = `Заказ № ${order.number}`;
	const customer = root.querySelector('[data-order-customer]');
	if (customer) customer.textContent = order.customer?.name || 'Не указано';
	const setText = (selector, value) => { const node = root.querySelector(selector); if (node) node.textContent = value || 'Не указано'; };
	setText('[data-order-name]', order.customer?.name);
	setText('[data-order-email]', order.customer?.email);
	setText('[data-order-phone]', order.customer?.phone);
	setText('[data-order-city]', order.customer?.city);
	setText('[data-order-address]', order.customer?.address);
	setText('[data-order-delivery]', order.customer?.address || order.customer?.delivery);
	setText('[data-order-delivery-method]', order.customer?.delivery);
	setText('[data-order-total-summary]', formatPrice(order.total));
	setText('[data-payment-amount]', formatPrice(order.total));
	const payment = root.querySelector('[data-order-payment]');
	if (payment) payment.textContent = order.customer?.payment || 'Не указано';
	const paymentSelect = root.querySelector('[data-order-payment-select]');
	if (paymentSelect) {
		if (import.meta.env.VITE_API_MODE === 'production') paymentSelect.disabled = true;
		const currentPayment = order.customer?.payment || (import.meta.env.VITE_API_MODE === 'production' ? 'Оплата не подключена' : 'При получении (демо)');
		if (![...paymentSelect.options].some((option) => option.value === currentPayment)) { const option = document.createElement('option'); option.value = currentPayment; option.textContent = currentPayment; paymentSelect.append(option); }
		paymentSelect.value = currentPayment;
	}
	const paymentMessage = root.querySelector('[data-order-payment-message]');
	const paymentSaveButton = root.querySelector('[data-order-payment-save]');
	if (import.meta.env.VITE_API_MODE === 'production' && paymentSaveButton) paymentSaveButton.disabled = true;
	paymentSaveButton?.addEventListener('click', async () => {
		const nextPayment = paymentSelect?.value || '';
		try {
			const result = await mockApi.updateOrderPayment(order.number, nextPayment);
			write(ORDERS_KEY, getOrders().map((item) => item.number === order.number ? result.order : item));
			if (payment) payment.textContent = nextPayment;
			if (paymentMessage) { paymentMessage.textContent = 'Способ оплаты обновлён в mock backend.'; paymentMessage.hidden = false; }
		} catch (error) {
			if (paymentMessage) { paymentMessage.textContent = error.message; paymentMessage.hidden = false; }
		}
	});
	root.querySelector('[data-order-pay]')?.addEventListener('click', () => { if (paymentMessage) { paymentMessage.textContent = 'Платёжный сервис не подключён. Оплата не выполнялась.'; paymentMessage.hidden = false; } });
	if (customer) customer.textContent = [order.customer?.name, order.customer?.email, order.customer?.phone].filter(Boolean).join(' · ');
	const list = root.querySelector('[data-order-items]');
	if (list) {
		list.replaceChildren();
		order.items.forEach((item) => {
			const product = getProduct(item.productId);
			if (!product) return;
			const variant = product.variants.find((v) => v.id === item.variantId);
			const row = document.createElement('div'); row.className = 'cart-item';
			const info = document.createElement('div'); info.className = 'cart-col cart-item__info';
			const image = document.createElement('div'); image.className = 'cart-item__img';
			const picture = document.createElement('img'); picture.src = product.image; picture.alt = product.imageAlt || product.title; picture.loading = 'lazy'; image.append(picture);
			const text = document.createElement('div'); text.className = 'cart-item__text';
			const name = document.createElement('a'); name.className = 'cart-item__title'; name.href = '/product.html?id=' + encodeURIComponent(product.id); name.textContent = product.title;
			const meta = document.createElement('div'); meta.className = 'cart-item__meta'; meta.textContent = variant?.label || '';
			text.append(name, meta); info.append(image, text);
			const price = document.createElement('div'); price.className = 'cart-col'; price.textContent = formatPrice(product.price);
			const discount = document.createElement('div'); discount.className = 'cart-col'; discount.textContent = '0 ₽';
			const quantity = document.createElement('div'); quantity.className = 'cart-col'; quantity.textContent = String(item.quantity);
			const sum = document.createElement('div'); sum.className = 'cart-col cart-col--sum'; sum.textContent = formatPrice(product.price * item.quantity);
			row.append(info, price, discount, quantity, sum); list.append(row);
		});
	}
	const total = root.querySelector('[data-order-total]');
	if (total) total.textContent = formatPrice(order.total);
	const paymentStatus = root.querySelector('[data-payment-status]');
	if (paymentStatus) paymentStatus.textContent = order.status === 'delivered' ? 'Оплачено' : 'Не оплачено';
	const deliveryStatus = root.querySelector('[data-delivery-status]');
	if (deliveryStatus) deliveryStatus.textContent = order.status === 'delivered' ? 'Доставлено' : order.status === 'canceled' ? 'Отменено' : 'Ожидает обработки';
	const status = root.querySelector('[data-order-status]');
	if (status) status.textContent = ({ pending: 'Ожидает обработки', delivered: 'Доставлен', canceled: 'Отменён' })[order.status] || 'Принят';
	const repeat = root.querySelector('[data-order-repeat]');
	if (repeat) repeat.addEventListener('click', () => {
		let added = 0;
		order.items.forEach((item) => { const product = getProduct(item.productId); const variant = product?.variants.find((v) => v.id === item.variantId); if (!product || !variant) return; try { app.cart.addItem({ id: product.id, variantId: variant.id, stock: variant.stock }, item.quantity); added += item.quantity; } catch {} });
		repeat.textContent = added ? 'Добавлено в корзину' : 'Товары недоступны';
	});
	const cancel = root.querySelector('[data-order-cancel]');
	if (cancel) { cancel.hidden = order.status !== 'pending'; cancel.href = '/order-canceled.html?id=' + encodeURIComponent(order.number); }
}

export function initAccountPages(app) {
	const login = document.querySelector('[data-auth-form]');
	login?.addEventListener('submit', async (event) => {
		event.preventDefault();
		if (!validateForm(login)) return;
		try {
			const result = await mockApi.login(Object.fromEntries(new FormData(login)));
			write(USER_KEY, result.user);
			message(login, 'Вход выполнен.');
			setTimeout(() => { location.href = '/user.html'; }, 500);
		} catch (error) { message(login, error.message, true); }
	});

	const registration = document.querySelector('[data-registration-form]');
	registration?.addEventListener('submit', async (event) => {
		event.preventDefault();
		if (!validateForm(registration)) return;
		const data = Object.fromEntries(new FormData(registration));
		if (data.password !== data.confirm_password) { message(registration, 'Пароли не совпадают.', true); return; }
		try {
			const result = await mockApi.register({ name: data.name, email: data.email, phone: data.phone, password: data.password });
			write(USER_KEY, result.user);
			message(registration, 'Демо-аккаунт создан.');
			setTimeout(() => { location.href = '/user.html'; }, 500);
		} catch (error) { message(registration, error.message, true); }
	});

	const reset = document.querySelector('[data-reset-form]');
	reset?.addEventListener('submit', (event) => {
		event.preventDefault();
		if (!validateForm(reset)) return;
		message(reset, 'Это демонстрация: письмо не отправлено, восстановление пароля на сервере не подключено.');
	});

	const profile = document.querySelector('[data-profile-form]');
	if (profile) {
		const user = getUser() || {};
		['name', 'email', 'phone'].forEach((key) => { const field = profile.elements.namedItem(key); if (field) field.value = user[key] || ''; });
		profile.addEventListener('submit', async (event) => {
			event.preventDefault();
			if (!validateForm(profile)) return;
			const data = Object.fromEntries(new FormData(profile));
			try {
				const result = await mockApi.updateProfile(data);
				write(USER_KEY, result.user);
				message(profile, import.meta.env.VITE_API_MODE === 'production' ? 'Профиль обновлён.' : 'Профиль обновлён в mock backend.');
			} catch (error) { message(profile, error.message, true); }
		});
	}

	const subscription = document.querySelector('[data-subscription-form]');
	if (subscription) {
		const saved = read(SUBSCRIPTION_KEY, {});
		if (saved.email) subscription.elements.email.value = saved.email;
		if (saved.news) subscription.elements.news.checked = true;
		if (saved.format) {
			const format = subscription.querySelector('[name="format"][value="' + saved.format + '"]');
			if (format) format.checked = true;
		}
		subscription.addEventListener('submit', async (event) => {
			event.preventDefault();
			if (!validateForm(subscription)) return;
			const data = Object.fromEntries(new FormData(subscription));
			data.news = subscription.elements.news.checked;
			try {
				await mockApi.subscribe(data);
				write(SUBSCRIPTION_KEY, data);
				message(subscription, import.meta.env.VITE_API_MODE === 'production' ? 'Подписка сохранена. Отправка рассылки пока не подключена.' : 'Подписка сохранена в mock backend. Реальная рассылка не подключена.');
			} catch (error) { message(subscription, error.message, true); }
		});
	}

	const passwordForm = document.querySelector('[data-password-form]');
	passwordForm?.addEventListener('submit', (event) => {
		event.preventDefault();
		if (!validateForm(passwordForm)) return;
		const data = new FormData(passwordForm);
		if (data.get('password') !== data.get('confirm_password')) { message(passwordForm, 'Пароли не совпадают.', true); return; }
		message(passwordForm, import.meta.env.VITE_API_MODE === 'production' ? 'Смена пароля на сервере пока не подключена.' : 'В демо-режиме пароль не сохраняется и не меняется на сервере.');
		passwordForm.reset();
	});

	const cancelForm = document.querySelector('[data-cancel-order-form]');
	if (cancelForm) {
		const number = new URLSearchParams(location.search).get('id');
		const orders = getOrders();
		const order = orders.find((item) => item.number === number);
		const title = document.querySelector('[data-cancel-order-number]');
		if (title) title.textContent = order ? order.number : '—';
		cancelForm.addEventListener('submit', async (event) => {
			event.preventDefault();
			if (!number) { message(cancelForm, 'Не указан номер заказа.', true); return; }
			const reason = new FormData(cancelForm).get('reason') || '';
			try {
				const result = await mockApi.cancelOrder(number, reason);
				write(ORDERS_KEY, getOrders().map((item) => item.number === number ? result.order : item));
				location.href = '/order-details.html?id=' + encodeURIComponent(number);
			} catch (error) { message(cancelForm, error.message, true); }
		});
	}
	const dashboard = document.querySelector('[data-account-dashboard]');
	if (dashboard) {
		const user = getUser();
		const name = dashboard.querySelector('[data-account-name]');
		if (name) name.textContent = user?.name || 'Гость';
		const count = dashboard.querySelector('[data-account-order-count]');
		if (count) count.textContent = String(getOrders().length);
		const email = dashboard.querySelector('[data-account-email]');
		if (email) email.textContent = user?.email || (import.meta.env.VITE_API_MODE === 'production' ? 'Войдите или создайте аккаунт' : 'Войдите или создайте демо-профиль');
	}
	const renderAccountData = () => {
		renderOrders(app, document.body.dataset.ordersStatus || 'all');
		renderOrderDetails(app);
		const successNumber = document.querySelector('[data-success-order-number]');
		if (successNumber) successNumber.textContent = new URLSearchParams(location.search).get('order') || getOrders().at(-1)?.number || '—';
		if (dashboard) {
			const count = dashboard.querySelector('[data-account-order-count]');
			if (count) count.textContent = String(getOrders().length);
		}
	};
	renderAccountData();
	mockApi.orders().then(({ items }) => {
		write(ORDERS_KEY, items);
		renderAccountData();
	}).catch(() => {});
	mockApi.me().then(({ user }) => {
		write(USER_KEY, user);
		if (profile) ['name', 'email', 'phone'].forEach((key) => {
			const field = profile.elements.namedItem(key);
			if (field && document.activeElement !== field) field.value = user[key] || '';
		});
		if (dashboard) {
			const name = dashboard.querySelector('[data-account-name]');
			const email = dashboard.querySelector('[data-account-email]');
			if (name) name.textContent = user.name || 'Покупатель';
			if (email) email.textContent = user.email || '';
		}
	}).catch(() => {});

	document.querySelectorAll('[data-account-sidebar]').forEach((nav) => nav.querySelectorAll('a').forEach((link) => { if (link.pathname === location.pathname) { link.classList.add('is-active'); link.setAttribute('aria-current', 'page'); } }));
	document.querySelectorAll('[data-password-toggle]').forEach((button) => button.addEventListener('click', () => { const input = button.parentElement.querySelector('input'); if (input) input.type = input.type === 'password' ? 'text' : 'password'; }));
	document.querySelectorAll('[data-demo-logout]').forEach((button) => button.addEventListener('click', async () => {
		try { await mockApi.logout(); } catch {}
		localStorage.removeItem(USER_KEY);
		location.href = '/account.html';
	}));
}
