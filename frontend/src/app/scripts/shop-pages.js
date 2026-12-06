import { categories, formatPrice, getProduct, products } from '../../data/products.js';

const DEMO_NOTE = 'Демо-каталог: названия, цены и остатки используются для проверки интерфейса.';

function createElement(tag, className, text) {
	const element = document.createElement(tag);
	if (className) element.className = className;
	if (text !== undefined) element.textContent = text;
	return element;
}

function createNotice() {
	return createElement('p', 'shop-note', DEMO_NOTE);
}

function createProductCard(product, app) {
	const card = createElement('article', 'product-card');
	const media = createElement('a', 'product-card__media');
	media.href = `/product.html?id=${encodeURIComponent(product.id)}`;
	const image = document.createElement('img');
	image.src = product.image;
	image.alt = product.imageAlt;
	image.loading = 'lazy';
	media.append(image);

	const favorite = createElement('button', 'product-card__favorite');
	favorite.type = 'button';
	favorite.setAttribute('aria-label', 'Добавить в избранное');
	favorite.setAttribute('aria-pressed', String(app.favorites.hasItem(product.id)));
	favorite.textContent = '♡';
	if (app.favorites.hasItem(product.id)) favorite.classList.add('is-active');
	favorite.addEventListener('click', () => {
		app.favorites.toggleItem(product.id);
		const active = app.favorites.hasItem(product.id);
		favorite.classList.toggle('is-active', active);
		favorite.setAttribute('aria-pressed', String(active));
		favorite.setAttribute('aria-label', active ? 'Убрать из избранного' : 'Добавить в избранное');
	});
	media.append(favorite);

	const body = createElement('div', 'product-card__body');
	body.append(createElement('p', 'product-card__brand', product.brand));
	const title = createElement('a', 'product-card__title', product.title);
	title.href = media.href;
	body.append(title);
	body.append(createElement('p', 'product-card__sku', `Арт. ${product.sku}`));
	body.append(createElement('p', 'product-card__price', formatPrice(product.price)));

	const actions = createElement('div', 'product-card__actions');
	const details = createElement('a', 'button button--secondary', 'Подробнее');
	details.href = media.href;
	const add = createElement('button', 'button', 'В корзину');
	add.type = 'button';
	add.addEventListener('click', () => {
		try {
			app.cart.addItem({ id: product.id, variantId: product.variants[0].id, stock: product.variants[0].stock });
			add.textContent = 'В корзине';
			add.classList.add('is-added');
		} catch (error) {
			add.textContent = error.message;
		}
	});
	actions.append(details, add);
	body.append(actions);
	card.append(media, body);
	return card;
}

function renderCatalog(app) {
	const categoryGrid = document.querySelector('[data-category-grid]');
	const productGrid = document.querySelector('[data-product-grid]');
	const title = document.querySelector('[data-catalog-title]');
	const categorySection = document.querySelector('[data-catalog-categories]');
	const productSection = document.querySelector('[data-catalog-products]');
	if (!categoryGrid || !productGrid) return;

	categories.forEach((category) => {
		const link = createElement('a', 'shop-category');
		link.href = `/catalog.html?category=${encodeURIComponent(category.filter)}`;
		const image = document.createElement('img');
		image.src = category.image;
		image.alt = '';
		image.loading = 'lazy';
		link.append(image);
		const content = createElement('span', 'shop-category__content');
		content.append(createElement('strong', '', category.title));
		content.append(createElement('small', '', category.count));
		link.append(content);
		categoryGrid.append(link);
	});

	const params = new URLSearchParams(window.location.search);
	const filter = params.get('category') || 'all';
	const query = (params.get('q') || '').trim().toLocaleLowerCase('ru');
	if (categorySection) categorySection.hidden = filter !== 'all' || Boolean(query);
	if (productSection) productSection.hidden = filter === 'all' && !query;
	const filtered = filter === 'all' ? products : products.filter((product) => product.category === filter);
	const visibleProducts = query
		? filtered.filter((product) => [product.title, product.brand, product.categoryLabel, product.sku].join(' ').toLocaleLowerCase('ru').includes(query))
		: filtered;
	const labels = {
		bags: 'Женские сумки', clothing: 'Женская одежда', 'men-clothing': 'Мужская одежда',
		'women-shoes': 'Женская обувь', 'men-shoes': 'Мужская обувь', 'men-bags': 'Мужские сумки',
		kids: 'Детская одежда', glasses: 'Очки', accessories: 'Аксессуары', sale: 'Распродажа',
	};
	if (title) title.textContent = query ? `Результаты поиска: «${params.get('q')}»` : labels[filter] || 'Популярные товары';
	visibleProducts.forEach((product) => productGrid.append(createProductCard(product, app)));
	if (!visibleProducts.length) productGrid.append(createElement('p', 'shop-empty', query ? 'По вашему запросу ничего не найдено. Попробуйте изменить запрос.' : 'В этой категории пока нет демонстрационных товаров.'));
}

function renderProduct(app) {
	const root = document.querySelector('[data-product-detail]');
	if (!root) return;
	const product = getProduct(new URLSearchParams(window.location.search).get('id'));
	const image = root.querySelector('[data-product-image]');
	const title = document.querySelector('[data-product-title]');
	const brand = root.querySelector('[data-product-brand]');
	const sku = root.querySelector('[data-product-sku]');
	const price = root.querySelector('[data-product-price]');
	const description = root.querySelector('[data-product-description]');
	const variants = root.querySelector('[data-product-variant]');
	const favorite = root.querySelector('[data-product-favorite]');
	const add = root.querySelector('[data-product-add]');
	const breadcrumb = document.querySelector('[data-product-breadcrumb]');
	image.src = product.image;
	image.alt = product.imageAlt;
	title.textContent = product.title;
	if (breadcrumb) breadcrumb.textContent = product.title;
	brand.textContent = product.brand;
	sku.textContent = `Артикул: ${product.sku}`;
	price.textContent = formatPrice(product.price);
	description.textContent = product.description;
	product.variants.forEach((variant) => {
		const option = document.createElement('option');
		option.value = variant.id;
		option.textContent = variant.label;
		variants.append(option);
	});
	function updateFavorite() {
		const active = app.favorites.hasItem(product.id);
		favorite.classList.toggle('is-active', active);
		favorite.setAttribute('aria-pressed', String(active));
		favorite.textContent = active ? '♥ В избранном' : '♡ В избранное';
	}
	favorite.addEventListener('click', () => {
		app.favorites.toggleItem(product.id);
		updateFavorite();
	});
	updateFavorite();
	add.addEventListener('click', () => {
		const variant = product.variants.find((item) => item.id === variants.value) || product.variants[0];
		try {
			app.cart.addItem({ id: product.id, variantId: variant.id, stock: variant.stock });
			add.textContent = 'Добавлено в корзину';
		} catch (error) {
			add.textContent = error.message;
		}
	});
}

function renderFavorites(app) {
	const grid = document.querySelector('[data-favorites-grid]');
	const empty = document.querySelector('[data-favorites-empty]');
	const clear = document.querySelector('[data-favorites-clear]');
	if (!grid) return;
	function update() {
		grid.replaceChildren();
		const saved = app.favorites.getState().items;
		const items = products.filter((product) => saved.includes(product.id));
		empty.hidden = items.length > 0;
		items.forEach((product) => grid.append(createProductCard(product, app)));
	}
	clear?.addEventListener('click', () => {
		app.favorites.getState().items.forEach((id) => app.favorites.removeItem(id));
		update();
	});
	app.favorites.subscribe(update);
	update();
}

function renderCart(app) {
	const list = document.querySelector('[data-cart-items]');
	const empty = document.querySelector('[data-cart-empty]');
	const summary = document.querySelector('[data-cart-summary]');
	const total = document.querySelector('[data-cart-total]');
	const count = document.querySelector('[data-cart-page-count]');
	const clear = document.querySelector('[data-cart-clear]');
	if (!list) return;

	function update() {
		list.replaceChildren();
		const cart = app.cart.getState();
		let totalPrice = 0;
		let totalCount = 0;
		cart.items.forEach((item) => {
			const product = products.find((entry) => entry.id === item.productId);
			if (!product) return;
			const variant = product.variants.find((entry) => entry.id === item.variantId);
			const row = createElement('article', 'cart-line');
			const image = document.createElement('img');
			image.src = product.image;
			image.alt = product.imageAlt;
			image.loading = 'lazy';
			const info = createElement('div', 'cart-line__info');
			info.append(createElement('p', 'product-card__brand', product.brand));
			const title = createElement('a', 'cart-line__title', product.title);
			title.href = `/product.html?id=${encodeURIComponent(product.id)}`;
			info.append(title, createElement('p', 'cart-line__variant', variant?.label || ''));
			const controls = createElement('div', 'cart-line__controls');
			const minus = createElement('button', 'quantity-button', '−');
			minus.type = 'button';
			minus.setAttribute('aria-label', 'Уменьшить количество');
			minus.addEventListener('click', () => app.cart.setQuantity(item.productId, item.variantId, item.quantity - 1, variant?.stock));
			const quantity = createElement('span', 'cart-line__quantity', String(item.quantity));
			const plus = createElement('button', 'quantity-button', '+');
			plus.type = 'button';
			plus.setAttribute('aria-label', 'Увеличить количество');
			plus.disabled = variant?.stock != null && item.quantity >= variant.stock;
			plus.addEventListener('click', () => app.cart.setQuantity(item.productId, item.variantId, item.quantity + 1, variant?.stock));
			controls.append(minus, quantity, plus);
			const price = createElement('strong', 'cart-line__price', formatPrice(product.price * item.quantity));
			const remove = createElement('button', 'cart-line__remove', 'Удалить');
			remove.type = 'button';
			remove.addEventListener('click', () => app.cart.removeItem(item.productId, item.variantId));
			row.append(image, info, controls, price, remove);
			list.append(row);
			totalPrice += product.price * item.quantity;
			totalCount += item.quantity;
		});
		empty.hidden = cart.items.length > 0;
		summary.hidden = cart.items.length === 0;
		total.textContent = formatPrice(totalPrice);
		count.textContent = `${totalCount} ${totalCount === 1 ? 'товар' : totalCount > 1 && totalCount < 5 ? 'товара' : 'товаров'}`;
	}
	clear?.addEventListener('click', () => app.cart.clear());
	app.cart.subscribe(update);
	update();
}

export function initShopPages(app) {
	renderCatalog(app);
	renderProduct(app);
	renderFavorites(app);
	renderCart(app);
	document.querySelectorAll('[data-demo-note]').forEach((node) => node.replaceChildren(createNotice()));
}
