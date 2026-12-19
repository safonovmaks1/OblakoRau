import { categories, formatPrice, getProduct, products } from '../../data/products.js';
import Swiper from 'swiper';
import { Navigation } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/navigation';
import { validateForm } from './form-validation.js';
import { mockApi } from '../../services/api/mock-api.js';

const DEMO_NOTE = 'Демо-каталог: названия, цены и остатки используются для проверки интерфейса. Реальные заказы и платежи не подключены.';

function el(tag, className, text) {
	const node = document.createElement(tag);
	if (className) node.className = className;
	if (text !== undefined) node.textContent = text;
	return node;
}

function notice() { return el('p', 'shop-note', import.meta.env.VITE_API_MODE === 'production' ? 'Заказы сохраняются в тестовой базе. Онлайн-оплата и расчёт доставки пока не подключены.' : DEMO_NOTE); }

function createProductCard(product, app) {
	const view = document.body.dataset.catalogView || 'grid';
	const card = el('article', 'product-card');
	card.dataset.view = view;
	card.classList.toggle('product-card--compact', view === 'compact');
	card.classList.toggle('product-card--line', view === 'line');
	const productUrl = `/product.html?id=${encodeURIComponent(product.id)}`;
	const media = el('div', 'product-card__media');
	const imageLink = el('a', 'product-card__image-link');
	imageLink.href = productUrl;
	const image = document.createElement('img');
	image.src = product.image; image.alt = product.imageAlt; image.loading = 'lazy';
	imageLink.append(image);
	media.append(imageLink);

	const makeIcon = (name, path) => {
		const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
		svg.setAttribute('viewBox', '0 0 24 24');
		svg.setAttribute('aria-hidden', 'true');
		svg.classList.add('icon');
		const shape = document.createElementNS('http://www.w3.org/2000/svg', 'path');
		shape.setAttribute('d', path);
		svg.append(shape);
		return svg;
	};
	const links = el('ul', 'product-links');
	const makeLinkItem = (label, iconName, path) => {
		const item = el('li', 'product-links__item');
		const button = el('button', 'product-links__link');
		button.type = 'button';
		button.setAttribute('aria-label', label);
		button.append(makeIcon(iconName, path));
		item.append(button);
		links.append(item);
		return button;
	};

	const favorite = makeLinkItem(
		app.favorites.hasItem(product.id) ? 'Убрать из избранного' : 'Добавить в избранное',
		'heart',
		'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z'
	);
	favorite.classList.add('product-card__favorite');
	favorite.setAttribute('aria-pressed', String(app.favorites.hasItem(product.id)));
	favorite.classList.toggle('is-active', app.favorites.hasItem(product.id));
	favorite.addEventListener('click', () => {
		app.favorites.toggleItem(product.id);
		const active = app.favorites.hasItem(product.id);
		favorite.classList.toggle('is-active', active);
		favorite.setAttribute('aria-pressed', String(active));
		favorite.setAttribute('aria-label', active ? 'Убрать из избранного' : 'Добавить в избранное');
	});

	const quickBuy = makeLinkItem('Купить в 1 клик', 'shopping-bag', 'M6 7h12l1 14H5L6 7Zm3 0a3 3 0 0 1 6 0');
	quickBuy.dataset.modalOpen = '#buy';
	quickBuy.dataset.buyProduct = product.title;
	const details = makeLinkItem('Быстрый просмотр', 'eye', 'M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Zm10-3.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z');
	details.dataset.modalOpen = '#checkout-card';
	details.dataset.quickViewId = product.id;
	details.dataset.quickViewTitle = product.title;
	details.dataset.quickViewBrand = product.brand;
	details.dataset.quickViewSku = product.sku;
	details.dataset.quickViewPrice = formatPrice(product.price);
	details.dataset.quickViewImage = product.image;
	details.dataset.productUrl = productUrl;
	media.append(links);

	const body = el('div', 'product-card__body');
	body.append(el('p', 'product-card__brand', product.brand));
	const title = el('a', 'product-card__title', product.title);
	title.href = media.href;
	body.append(title, el('p', 'product-card__sku', `Арт. ${product.sku}`), el('p', 'product-card__price', formatPrice(product.price)));

	const actions = el('div', 'product-card__actions');
	const variantSelect = document.createElement('select');
	variantSelect.className = 'product-card__variant';
	variantSelect.setAttribute('aria-label', 'Размер или вариант');
	variantSelect.hidden = true;
	variantSelect.tabIndex = -1;
	variantSelect.setAttribute('aria-hidden', 'true');
	product.variants.forEach((variant) => {
		const option = document.createElement('option');
		option.value = variant.id; option.textContent = variant.label; variantSelect.append(option);
	});

	let quantity = 1;
	const selected = () => product.variants.find((variant) => variant.id === variantSelect.value) || product.variants[0];
	const counter = el('div', 'product-card__counter');
	const minus = el('button', '', '−'); minus.type = 'button'; minus.setAttribute('aria-label', 'Уменьшить количество');
	const qty = el('output', '', '1');
	const plus = el('button', '', '+'); plus.type = 'button'; plus.setAttribute('aria-label', 'Увеличить количество');
	counter.append(minus, qty, plus);

	const sizeOptions = el('div', 'size-options product-card__sizes');
	const sizeLabel = el('div', 'size-options__label', 'Размер одежды');
	const currentSize = el('span', 'size-options__current', ` — ${selected().label}`);
	sizeLabel.append(currentSize);
	const sizeWrapper = el('div', 'size-options__wrapper');
	const sizeButtons = product.variants.map((variant, index) => {
		const button = el('button', 'button button--inverse size-button', variant.label);
		button.type = 'button';
		button.dataset.value = variant.id;
		button.setAttribute('aria-pressed', String(index === 0));
		button.disabled = variant.stock < 1;
		button.addEventListener('click', () => {
			if (button.disabled) return;
			variantSelect.value = variant.id;
			quantity = 1;
			syncCounter();
		});
		sizeWrapper.append(button);
		return button;
	});
	sizeOptions.append(sizeLabel, sizeWrapper);

	const add = el('button', 'button', 'В корзину');
	add.type = 'button';
	const syncCounter = () => {
		const variant = selected();
		qty.textContent = String(quantity);
		minus.disabled = quantity <= 1;
		plus.disabled = quantity >= variant.stock;
		add.disabled = variant.stock < 1;
		currentSize.textContent = ` — ${variant.label}`;
		sizeButtons.forEach((button) => {
			const active = button.dataset.value === variant.id;
			button.classList.toggle('active', active);
			button.setAttribute('aria-pressed', String(active));
		});
	};
	minus.addEventListener('click', () => { quantity = Math.max(1, quantity - 1); syncCounter(); });
	plus.addEventListener('click', () => { quantity = Math.min(selected().stock, quantity + 1); syncCounter(); });
	add.addEventListener('click', () => {
		try {
			const variant = selected();
			app.cart.addItem({ id: product.id, variantId: variant.id, stock: variant.stock }, quantity);
			add.textContent = 'В корзине'; add.classList.add('is-added');
		} catch (error) { add.textContent = error.message; }
	});


	if (view === 'line') {
		const lineDetails = el('div', 'product-card__line-details');
		const description = el('p', 'product-card__line-description', product.description);
		const facts = el('dl', 'product-card__line-facts');
		[
			['Бренд', product.brand],
			['Категория', product.categoryLabel || 'Аксессуары'],
			['Артикул', product.sku],
			['Наличие', product.variants.some((variant) => variant.stock > 0) ? 'В наличии' : 'Нет в наличии'],
		].forEach(([label, value]) => {
			const term = el('dt', '', label);
			const detail = el('dd', '', value);
			facts.append(term, detail);
		});
		lineDetails.append(description, facts);
		body.append(lineDetails);
	}

	actions.append(variantSelect, counter, add, sizeOptions);
	body.append(actions);
	card.append(media, body);
	syncCounter();
	return card;
}

function renderCatalog(app) {
	const categoryGrid = document.querySelector('[data-category-grid]');
	const productGrid = document.querySelector('[data-product-grid]');
	if (!productGrid) return;

	const title = document.querySelector('[data-catalog-title]');
	const categorySection = document.querySelector('[data-catalog-categories]');
	const productSection = document.querySelector('[data-catalog-products]');
	const params = new URLSearchParams(location.search);
	const isLegacyCategoryPage = location.pathname.includes('catalog-page');
	const filter = params.get('category') || (isLegacyCategoryPage ? 'clothing' : 'all');
	const view = document.body.dataset.catalogView || 'grid';
	const viewPages = { grid: '/catalog-page.html', compact: '/catalog-page-md.html', line: '/catalog-page-line.html' };
	const query = (params.get('q') || '').trim().toLocaleLowerCase('ru');
	let currentPage = 1;
	const pageSize = 12;

	document.querySelectorAll('[data-catalog-view-link]').forEach((link) => {
		const target = viewPages[link.dataset.catalogViewLink];
		if (!target) return;
		const viewParams = new URLSearchParams(params);
		viewParams.set('category', filter);
		link.href = target + '?' + viewParams.toString();
		link.classList.toggle('is-active', link.dataset.catalogViewLink === view);
		link.setAttribute('aria-current', link.dataset.catalogViewLink === view ? 'page' : 'false');
	});
	productGrid.classList.toggle('product-grid--line', view === 'line');
	productGrid.classList.toggle('product-grid--compact', view === 'compact');

	if (categoryGrid && !categoryGrid.dataset.ready) {
		categories.forEach((category) => {
			const link = el('a', 'shop-category');
			link.href = `/catalog-page.html?category=${encodeURIComponent(category.filter)}`;
			const image = document.createElement('img');
			image.src = category.image;
			image.alt = '';
			image.loading = 'lazy';
			const content = el('span', 'shop-category__content');
			content.append(el('strong', '', category.title), el('small', '', category.count));
			link.append(image, content);
			categoryGrid.append(link);
		});
		categoryGrid.dataset.ready = 'true';
	}
	if (categorySection) categorySection.hidden = filter !== 'all' || Boolean(query);
	if (productSection) productSection.hidden = filter === 'all' && !query;

	const controls = document.querySelector('[data-catalog-controls]');
	const layer = document.querySelector('[data-filter-layer]');
	const toggle = document.querySelector('[data-filter-toggle]');
	const closeButtons = document.querySelectorAll('[data-filter-close]');
	const applyButton = document.querySelector('[data-filter-apply]');
	const clear = controls?.querySelector('[data-filter-clear]');
	const field = (name) => controls?.querySelector(`[data-filter-${name}]`);
	const brandSelect = field('brand');
	const sizeSelect = field('size');
	const typeSelect = field('type');
	const shoeSizeSelect = field('shoe-size');
	const clothingSizeSelect = field('clothing-size');
	const beltSizeSelect = field('belt-size');
	const colorSelect = field('color');
	const materialSelect = field('material');
	const sortSelect = controls?.querySelector('[data-sort-products]');
	const minPrice = controls?.querySelector('[data-price-min]');
	const maxPrice = controls?.querySelector('[data-price-max]');
	const filterCount = document.querySelector('[data-filter-count]');
	const tags = document.querySelector('[data-catalog-tags]');
	const pagination = document.querySelector('[data-catalog-pagination]');
	const seo = document.querySelector('[data-catalog-seo]');
	const seoContent = seo?.querySelector('[data-seo-content]');
	const seoToggle = seo?.querySelector('[data-seo-toggle]');

	const fillSelect = (select, values, placeholder) => {
		if (!select || select.dataset.ready) return;
		const fragment = document.createDocumentFragment();
		[...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ru', { numeric: true })).forEach((value) => {
			const option = document.createElement('option');
			option.value = value;
			option.textContent = value;
			fragment.append(option);
		});
		select.append(fragment);
		select.dataset.ready = 'true';
		if (placeholder) select.options[0].textContent = placeholder;
	};
	fillSelect(brandSelect, products.map((product) => product.brand), 'Все бренды');
	fillSelect(sizeSelect, products.flatMap((product) => product.variants.map((variant) => variant.label)), 'Все размеры');
	fillSelect(typeSelect, products.map((product) => product.subcategory).filter(Boolean).map((value) => ({
		outerwear: 'Верхняя одежда', dresses: 'Платья', trousers: 'Брюки', knitwear: 'Трикотаж',
		shirts: 'Рубашки', skirts: 'Юбки', sportswear: 'Спортивная одежда', shoes: 'Обувь',
		sneakers: 'Кроссовки и кеды', boots: 'Ботинки', handbags: 'Сумки', clutches: 'Клатчи',
		backpacks: 'Рюкзаки', wallets: 'Кошельки', girls: 'Для девочек', boys: 'Для мальчиков',
		tshirts: 'Футболки и поло', bags: 'Сумки',
	}[value] || value)), 'Любой вид');
	fillSelect(shoeSizeSelect, products.filter((p) => p.category.includes('shoes')).flatMap((p) => p.variants.map((v) => v.label)), 'Любой размер');
	fillSelect(clothingSizeSelect, products.filter((p) => ['clothing', 'men-clothing', 'kids'].includes(p.category)).flatMap((p) => p.variants.map((v) => v.label)), 'Любой размер');
	fillSelect(beltSizeSelect, products.filter((p) => p.category === 'accessories').flatMap((p) => p.variants.map((v) => v.label)), 'Любой размер');
	fillSelect(colorSelect, products.map((p) => p.color), 'Любой цвет');
	fillSelect(materialSelect, products.map((p) => p.material), 'Любой материал');

	const openFilters = () => {
		layer?.classList.add('is-open');
		toggle?.setAttribute('aria-expanded', 'true');
		document.body.classList.add('is-filter-open');
	};
	const closeFilters = () => {
		layer?.classList.remove('is-open');
		toggle?.setAttribute('aria-expanded', 'false');
		document.body.classList.remove('is-filter-open');
	};
	toggle?.addEventListener('click', openFilters);
	closeButtons.forEach((button) => button.addEventListener('click', closeFilters));
	applyButton?.addEventListener('click', closeFilters);
	document.addEventListener('keydown', (event) => {
		if (event.key === 'Escape' && layer?.classList.contains('is-open')) closeFilters();
	});

	const labels = {
		bags: 'Женские сумки', clothing: 'Женская одежда', 'men-clothing': 'Мужская одежда',
		'women-shoes': 'Женская обувь', 'men-shoes': 'Мужская обувь', 'men-bags': 'Мужские сумки',
		kids: 'Детская одежда', glasses: 'Очки', accessories: 'Аксессуары', sale: 'Распродажа',
	};
	const subLabels = {
		outerwear: 'Верхняя одежда', dresses: 'Платья', trousers: 'Брюки', knitwear: 'Трикотаж',
		shirts: 'Рубашки', skirts: 'Юбки', sportswear: 'Спортивная одежда', shoes: 'Обувь',
		sneakers: 'Кроссовки и кеды', boots: 'Ботинки', handbags: 'Сумки', clutches: 'Клатчи',
		backpacks: 'Рюкзаки', wallets: 'Кошельки', girls: 'Для девочек', boys: 'Для мальчиков',
		tshirts: 'Футболки и поло', bags: 'Сумки',
	};
	const setActiveFilterCount = () => {
		const active = [brandSelect, sizeSelect, typeSelect, shoeSizeSelect, clothingSizeSelect, beltSizeSelect, colorSelect, materialSelect]
			.filter((node) => node?.value).length + Number(Boolean(minPrice?.value)) + Number(Boolean(maxPrice?.value));
		if (filterCount) filterCount.textContent = active ? String(active) : '';
		toggle?.classList.toggle('has-active-filters', active > 0);
	};
	const renderTags = () => {
		if (!tags || tags.dataset.ready) return;
		[...new Set(products.map((product) => product.brand))].sort((a, b) => a.localeCompare(b, 'ru')).forEach((brand) => {
			const button = el('button', 'catalog-tags__link', brand);
			button.type = 'button';
			button.dataset.brandTag = brand;
			button.addEventListener('click', () => {
				if (brandSelect) brandSelect.value = brandSelect.value === brand ? '' : brand;
				currentPage = 1;
				render();
			});
			tags.append(button);
		});
		tags.dataset.ready = 'true';
	};
	renderTags();

	// Одновременно раскрываем только одну группу фильтров, как в старом каталоге.
	const filterGroups = controls?.querySelectorAll('.catalog-filter-group') || [];
	filterGroups.forEach((group) => {
		group.addEventListener('toggle', () => {
			if (!group.open) return;
			filterGroups.forEach((other) => {
				if (other !== group) other.open = false;
			});
		});
	});
	document.addEventListener('click', (event) => {
		if (event.target.closest('.catalog-filter-area')) return;
		filterGroups.forEach((group) => { group.open = false; });
	});

	const renderPagination = (totalPages) => {
		if (!pagination) return;
		pagination.replaceChildren();
		if (totalPages <= 1) {
			pagination.hidden = true;
			return;
		}
		pagination.hidden = false;
		const list = el('div', 'pagination__list');
		const addPage = (page, text, disabled = false) => {
			const button = el('button', 'pagination__link' + (page === currentPage ? ' pagination__link--current' : ''), text);
			button.type = 'button';
			button.disabled = disabled || page === currentPage;
			if (page === currentPage) button.setAttribute('aria-current', 'page');
			button.addEventListener('click', () => {
				currentPage = page;
				render();
				productGrid.scrollIntoView({ behavior: 'smooth', block: 'start' });
			});
			list.append(button);
		};
		addPage(Math.max(1, currentPage - 1), '‹', currentPage === 1);
		const pages = new Set([1, totalPages, currentPage - 1, currentPage, currentPage + 1]);
		let previous = 0;
		[...pages].filter((page) => page >= 1 && page <= totalPages).sort((a, b) => a - b).forEach((page) => {
			if (previous && page - previous > 1) list.append(el('span', 'pagination__ellipsis', '…'));
			addPage(page, String(page));
			previous = page;
		});
		addPage(Math.min(totalPages, currentPage + 1), '›', currentPage === totalPages);
		pagination.append(list);
	};

	const render = () => {
		let list = filter === 'all' ? [...products] : products.filter((product) => product.category === filter);
		const subFilter = params.get('sub');
		if (subFilter) list = list.filter((product) => product.subcategory === subFilter);
		if (query) list = list.filter((product) => [product.title, product.brand, product.categoryLabel, product.sku].join(' ').toLocaleLowerCase('ru').includes(query));
		if (brandSelect?.value) list = list.filter((product) => product.brand === brandSelect.value);
		if (sizeSelect?.value) list = list.filter((product) => product.variants.some((variant) => variant.label === sizeSelect.value));
		if (typeSelect?.value) list = list.filter((product) => product.subcategory === Object.keys(subLabels).find((key) => subLabels[key] === typeSelect.value));
		if (shoeSizeSelect?.value) list = list.filter((product) => product.category.includes('shoes') && product.variants.some((variant) => variant.label === shoeSizeSelect.value));
		if (clothingSizeSelect?.value) list = list.filter((product) => ['clothing', 'men-clothing', 'kids'].includes(product.category) && product.variants.some((variant) => variant.label === clothingSizeSelect.value));
		if (beltSizeSelect?.value) list = list.filter((product) => product.category === 'accessories' && product.variants.some((variant) => variant.label === beltSizeSelect.value));
		if (colorSelect?.value) list = list.filter((product) => product.color === colorSelect.value);
		if (materialSelect?.value) list = list.filter((product) => product.material === materialSelect.value);
		const min = Number(minPrice?.value || 0);
		const max = Number(maxPrice?.value || 0);
		if (min > 0) list = list.filter((product) => product.price >= min);
		if (max > 0) list = list.filter((product) => product.price <= max);
		if (sortSelect?.value === 'popular-asc') list.reverse();
		if (sortSelect?.value === 'title-asc') list.sort((a, b) => a.title.localeCompare(b.title, 'ru'));
		if (sortSelect?.value === 'title-desc') list.sort((a, b) => b.title.localeCompare(a.title, 'ru'));
		if (sortSelect?.value === 'price-asc') list.sort((a, b) => a.price - b.price);
		if (sortSelect?.value === 'price-desc') list.sort((a, b) => b.price - a.price);

		const total = list.length;
		const totalPages = Math.max(1, Math.ceil(total / pageSize));
		currentPage = Math.min(currentPage, totalPages);
		const visible = list.slice((currentPage - 1) * pageSize, currentPage * pageSize);
		productGrid.replaceChildren();
		if (title) {
			const categoryTitle = labels[filter] || 'Популярные товары';
			const subTitle = subLabels[subFilter] || subFilter;
			title.textContent = query ? `Результаты поиска: «${params.get('q')}»` : subFilter ? `${categoryTitle} — ${subTitle}` : categoryTitle;
		}
		visible.forEach((product) => productGrid.append(createProductCard(product, app)));
		if (!total) productGrid.append(el('p', 'shop-empty', 'По выбранным условиям товары не найдены. Измените фильтры или сбросьте поиск.'));
		const count = document.querySelector('[data-catalog-count]');
		if (count) count.textContent = `${total} товаров`;
		document.querySelectorAll('[data-brand-tag]').forEach((button) => button.classList.toggle('is-active', button.dataset.brandTag === brandSelect?.value));
		setActiveFilterCount();
		renderPagination(totalPages);
		if (seo) seo.hidden = Boolean(query) || filter === 'all';
	};
	const filterFields = [brandSelect, sizeSelect, typeSelect, shoeSizeSelect, clothingSizeSelect, beltSizeSelect, colorSelect, materialSelect, sortSelect, minPrice, maxPrice];
	filterFields.forEach((node) => {
		node?.addEventListener('change', () => { currentPage = 1; render(); });
		node?.addEventListener('input', () => { currentPage = 1; render(); });
	});
	clear?.addEventListener('click', () => {
		filterFields.forEach((node) => {
			if (!node) return;
			if (node.tagName === 'SELECT') node.value = '';
			else node.value = '';
		});
		if (sortSelect) sortSelect.value = 'popular-desc';
		currentPage = 1;
		render();
	});
	if (seoContent && seoToggle) {
		seoToggle.addEventListener('click', () => {
			const expanded = seo.classList.toggle('is-expanded');
			seoToggle.setAttribute('aria-expanded', String(expanded));
			seoToggle.textContent = expanded ? 'Свернуть' : 'Читать полностью';
		});
	}
	render();
}

function renderProduct(app) {
	const root = document.querySelector('[data-product-detail]');
	if (!root) return;
	const product = getProduct(new URLSearchParams(location.search).get('id')) || (location.pathname.includes('cart-page') ? products[0] : null);
	if (!product) {
		root.replaceChildren(el('div', 'shop-empty-state', 'Товар не найден'));
		return;
	}
	const image = root.querySelector('[data-product-image]');
	const thumbs = root.querySelector('[data-product-thumbs]');
	const galleryPrev = root.querySelector('[data-product-gallery-prev]');
	const galleryNext = root.querySelector('[data-product-gallery-next]');
	const title = document.querySelector('[data-product-title]');
	const brand = root.querySelector('[data-product-brand]');
	const sku = root.querySelector('[data-product-sku]');
	const price = root.querySelector('[data-product-price]');
	const description = root.querySelector('[data-product-description]');
	const variants = root.querySelector('[data-product-variant]');
	const variantOptions = root.querySelector('[data-product-variant-options]');
	const favorite = root.querySelector('[data-product-favorite]');
	const add = root.querySelector('[data-product-add]');
	const qtyOutput = root.querySelector('[data-product-quantity]');
	const qtyMinus = root.querySelector('[data-quantity-minus]');
	const qtyPlus = root.querySelector('[data-quantity-plus]');
	const stockLabel = root.querySelector('[data-product-stock]');
	const quickBuy = root.querySelector('[data-quick-buy]');
	const breadcrumb = document.querySelector('[data-product-breadcrumb]');
	const categoryBreadcrumb = document.querySelector('[data-product-category]');
	const categoryLink = document.querySelector('[data-product-category-link]');
	const galleryImages = [...new Set((product.gallery || product.images || [product.image]).filter(Boolean))];
	let activeImageIndex = 0;
	const showGalleryImage = (index) => {
		activeImageIndex = (index + galleryImages.length) % galleryImages.length;
		image.src = galleryImages[activeImageIndex];
		image.alt = product.imageAlt + ' — изображение ' + (activeImageIndex + 1);
		if (thumbs) thumbs.querySelectorAll('button').forEach((button, i) => button.classList.toggle('is-active', i === activeImageIndex));
	};
	showGalleryImage(0);
	if (galleryPrev) { galleryPrev.hidden = galleryImages.length < 2; galleryPrev.addEventListener('click', () => showGalleryImage(activeImageIndex - 1)); }
	if (galleryNext) { galleryNext.hidden = galleryImages.length < 2; galleryNext.addEventListener('click', () => showGalleryImage(activeImageIndex + 1)); }
	if (thumbs) {
		thumbs.replaceChildren();
		galleryImages.forEach((src, index) => {
			const thumb = document.createElement('button'); thumb.type = 'button'; thumb.className = 'product-gallery__thumb' + (index === 0 ? ' is-active' : '');
			const thumbImage = document.createElement('img'); thumbImage.src = src; thumbImage.alt = 'Показать изображение ' + (index + 1); thumb.append(thumbImage);
			thumb.addEventListener('click', () => showGalleryImage(index));
			thumbs.append(thumb);
		});
		thumbs.hidden = galleryImages.length < 2;
	}
	title.textContent = product.title;
	document.title = `${product.title} — OBLAKO RAI`;
	if (breadcrumb) breadcrumb.textContent = product.title;
	if (categoryBreadcrumb) categoryBreadcrumb.textContent = product.categoryLabel || 'Каталог';
	if (categoryLink) categoryLink.href = product.category ? `/catalog.html?category=${encodeURIComponent(product.category)}` : '/catalog.html';
	brand.textContent = product.brand;
	sku.textContent = `Артикул: ${product.sku}`;
	price.textContent = formatPrice(product.price); description.textContent = product.description;
	variants.replaceChildren();
	variantOptions?.replaceChildren();
	let quantity = 1;
	product.variants.forEach((variant, index) => {
		const option = document.createElement('option');
		option.value = variant.id;
		option.textContent = variant.label;
		variants.append(option);

		if (variantOptions) {
			const button = document.createElement('button');
			button.type = 'button';
			button.className = 'size-button';
			button.textContent = variant.label;
			button.dataset.value = variant.id;
			button.setAttribute('aria-pressed', String(index === 0));
			button.disabled = variant.stock < 1;
			button.title = variant.stock > 0 ? 'Выбрать размер ' + variant.label : 'Нет в наличии';
			button.addEventListener('click', () => {
				if (button.disabled) return;
				variants.value = variant.id;
				quantity = 1;
				updateVariantButtons();
				updateQuantity();
			});
			variantOptions.append(button);
		}
	});
	const firstAvailableVariant = product.variants.find((variant) => variant.stock > 0) || product.variants[0];
	if (firstAvailableVariant) variants.value = firstAvailableVariant.id;
	const selectedVariant = () => product.variants.find((v) => v.id === variants.value) || product.variants[0];
	const updateVariantButtons = () => {
		variantOptions?.querySelectorAll('.size-button').forEach((button) => {
			const active = button.dataset.value === variants.value;
			button.classList.toggle('active', active);
			button.setAttribute('aria-pressed', String(active));
		});
	};
	const updateStock = () => {
		const variant = selectedVariant();
		if (stockLabel) stockLabel.textContent = variant.stock > 0 ? `В наличии: ${variant.stock} шт.` : 'Нет в наличии';
		if (qtyMinus) qtyMinus.disabled = quantity <= 1;
		if (qtyPlus) qtyPlus.disabled = variant.stock < 1 || quantity >= variant.stock;
		if (add) add.disabled = variant.stock < 1;
	};
	const updateQuantity = () => { if (qtyOutput) qtyOutput.textContent = String(quantity); updateStock(); };
	qtyMinus?.addEventListener('click', () => { quantity = Math.max(1, quantity - 1); updateQuantity(); });
	qtyPlus?.addEventListener('click', () => { quantity = Math.min(selectedVariant().stock, quantity + 1); updateQuantity(); });
	variants.addEventListener('change', () => { quantity = 1; updateVariantButtons(); updateQuantity(); });
	updateVariantButtons();
	const updateFavorite = () => {
		const active = app.favorites.hasItem(product.id);
		favorite.classList.toggle('is-active', active);
		favorite.setAttribute('aria-pressed', String(active));
		favorite.textContent = active ? '♥ В избранном' : '♡ В избранное';
	};
	favorite.addEventListener('click', () => { app.favorites.toggleItem(product.id); updateFavorite(); });
	updateFavorite();
	add.addEventListener('click', () => {
		const variant = selectedVariant();
		if (!variant || variant.stock < 1) return;
		try {
			app.cart.addItem({ id: product.id, variantId: variant.id, stock: variant.stock }, quantity);
			add.textContent = 'Добавлено в корзину';
			add.classList.add('is-added');
			window.setTimeout(() => {
				add.textContent = 'Добавить в корзину';
				add.classList.remove('is-added');
			}, 1800);
		} catch (error) {
			add.textContent = error.message;
		}
	});
	if (quickBuy) {
		quickBuy.dataset.modalOpen = '#buy';
		quickBuy.dataset.buyProduct = product.title;
	}
	document.querySelectorAll('[data-product-info]').forEach((button) => button.addEventListener('click', () => {
		if (button.dataset.productInfo === 'delivery') {
			const tab = document.querySelector('[data-product-tab="delivery"]');
			if (tab) tab.click();
		} else {
			const note = document.querySelector('[data-product-info-message]');
			if (note) { note.textContent = 'Подарочная упаковка будет доступна после подключения реального магазина.'; note.hidden = false; }
		}
	}));
	document.querySelectorAll('[data-product-tab]').forEach((button) => button.addEventListener('click', () => {
		document.querySelectorAll('[data-product-tab]').forEach((node) => node.classList.toggle('is-active', node === button));
		document.querySelectorAll('[data-product-panel]').forEach((node) => node.hidden = node.dataset.productPanel !== button.dataset.productTab);
	}));
	const characteristics = document.querySelector('[data-product-characteristics]');
	if (characteristics) {
		characteristics.replaceChildren();
		[['Бренд', product.brand], ['Артикул', product.sku], ['Категория', product.categoryLabel], ['Варианты', product.variants.map((v) => v.label).join(', ')]].forEach(([label, value]) => {
			const dt = document.createElement('dt'); dt.textContent = label;
			const dd = document.createElement('dd'); dd.textContent = value;
			characteristics.append(dt, dd);
		});
	}
	updateQuantity();
	try {
		const viewed = JSON.parse(localStorage.getItem('oblako-rau-viewed-products') || '[]');
		localStorage.setItem('oblako-rau-viewed-products', JSON.stringify([product.id, ...viewed.filter((id) => id !== product.id)].slice(0, 8)));
	} catch {}
}

function renderViewedProducts() {
	const section = document.querySelector('[data-viewed-section]');
	const slider = section?.querySelector('[data-viewed-slider]');
	const track = section?.querySelector('[data-viewed-grid]');
	if (!section || !slider || !track) return;
	let ids = [];
	try { ids = JSON.parse(localStorage.getItem('oblako-rau-viewed-products') || '[]'); } catch {}
	const viewed = ids.map((id) => products.find((product) => product.id === id)).filter(Boolean).slice(0, 8);
	track.replaceChildren();
	viewed.forEach((product) => {
		const slide = el('a', 'viewed-product swiper-slide');
		slide.href = `/product.html?id=${encodeURIComponent(product.id)}`;
		const media = el('span', 'viewed-product__media');
		const image = document.createElement('img');
		image.src = product.image;
		image.alt = product.imageAlt;
		image.loading = 'lazy';
		media.append(image);
		const info = el('span', 'viewed-product__info');
		const title = el('strong', 'viewed-product__title', product.title);
		const price = el('span', 'viewed-product__price', formatPrice(product.price));
		info.append(title, price);
		slide.append(media, info);
		track.append(slide);
	});
	section.hidden = viewed.length === 0;
	if (!viewed.length) return;
	const prev = section.querySelector('[data-viewed-prev]');
	const next = section.querySelector('[data-viewed-next]');
	new Swiper(slider, {
		modules: [Navigation],
		slidesPerView: 1.35,
		spaceBetween: 12,
		speed: 450,
		watchOverflow: true,
		navigation: { prevEl: prev, nextEl: next },
		breakpoints: {
			480: { slidesPerView: 2, spaceBetween: 14 },
			768: { slidesPerView: 3, spaceBetween: 16 },
			1024: { slidesPerView: 4, spaceBetween: 18 },
			1280: { slidesPerView: 5, spaceBetween: 20 },
		},
	});
}

function renderFavorites(app) {
	const grid = document.querySelector('[data-favorites-grid]');
	const empty = document.querySelector('[data-favorites-empty]');
	const clear = document.querySelector('[data-favorites-clear]');
	if (!grid) return;
	const layout = document.querySelector('.favorites-layout');
	const update = () => {
		grid.replaceChildren();
		const ids = app.favorites.getState().items;
		const items = products.filter((product) => ids.includes(product.id));
		empty.hidden = items.length > 0;
		layout?.classList.toggle('is-empty', items.length === 0);
		items.forEach((product) => {
			const item = el('li', 'favorite__item');
			item.append(createProductCard(product, app));
			grid.append(item);
		});
	};
	clear?.addEventListener('click', () => {
		[...app.favorites.getState().items].forEach((id) => app.favorites.removeItem(id));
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
	const update = () => {
		list.replaceChildren();
		const cart = app.cart.getState();
		let totalPrice = 0, totalCount = 0;
		cart.items.forEach((item) => {
			const product = products.find((p) => p.id === item.productId);
			if (!product) return;
			const variant = product.variants.find((v) => v.id === item.variantId);
			const row = el('article', 'cart-line');
			const image = document.createElement('img'); image.src = product.image; image.alt = product.imageAlt; image.loading = 'lazy';
			const info = el('div', 'cart-line__info');
			info.append(el('p', 'product-card__brand', product.brand));
			const name = el('a', 'cart-line__title', product.title); name.href = `/product.html?id=${encodeURIComponent(product.id)}`;
			info.append(name, el('p', 'cart-line__variant', variant?.label || ''));
			const controls = el('div', 'cart-line__controls');
			const minus = el('button', 'quantity-button', '−'); minus.type = 'button'; minus.setAttribute('aria-label', 'Уменьшить количество');
			minus.addEventListener('click', () => app.cart.setQuantity(item.productId, item.variantId, item.quantity - 1, variant?.stock));
			const qty = el('span', 'cart-line__quantity', String(item.quantity));
			const plus = el('button', 'quantity-button', '+'); plus.type = 'button'; plus.disabled = variant?.stock != null && item.quantity >= variant.stock; plus.setAttribute('aria-label', 'Увеличить количество');
			plus.addEventListener('click', () => app.cart.setQuantity(item.productId, item.variantId, item.quantity + 1, variant?.stock));
			controls.append(minus, qty, plus);
			const price = el('strong', 'cart-line__price', formatPrice(product.price * item.quantity));
			const unitPrice = el('p', 'cart-line__unit-price', `Цена за шт.: ${formatPrice(product.price)}`);
			const discount = el('p', 'cart-line__discount', 'Скидка: 0 ₽');
			info.append(unitPrice, discount);
			const remove = el('button', 'cart-line__remove', 'Удалить'); remove.type = 'button'; remove.addEventListener('click', () => app.cart.removeItem(item.productId, item.variantId));
			row.append(image, info, controls, price, remove); list.append(row);
			totalPrice += product.price * item.quantity; totalCount += item.quantity;
		});
		empty.hidden = totalCount > 0; summary.hidden = totalCount === 0;
		total.textContent = formatPrice(totalPrice);
		count.textContent = `${totalCount} ${totalCount === 1 ? 'товар' : totalCount > 1 && totalCount < 5 ? 'товара' : 'товаров'}`;
		const checkout = document.querySelector('[data-go-checkout]');
		if (checkout) checkout.href = '/checkout.html';
	};
	clear?.addEventListener('click', () => app.cart.clear());
	app.cart.subscribe(update); update();
}

function renderCheckout(app) {
	const form = document.querySelector('[data-checkout-form]');
	if (!form) return;
	const itemList = form.querySelector('[data-checkout-items]');
	const summary = form.querySelector('[data-checkout-summary]');
	const totalNode = form.querySelector('[data-checkout-total]');
	const empty = document.querySelector('[data-checkout-empty]');
	const cityInput = form.querySelector('[data-city-input]');
	const citySuggestions = form.querySelector('[data-city-suggestions]');
	const clear = form.querySelector('[data-checkout-clear]');
	const cities = ['Москва', 'Санкт-Петербург', 'Екатеринбург', 'Казань', 'Новосибирск', 'Сочи'];
	const savedUser = (() => { try { return JSON.parse(localStorage.getItem('oblako-rau-demo-user') || 'null'); } catch { return null; } })();
	['name', 'email', 'phone'].forEach((key) => { if (form.elements.namedItem(key) && savedUser?.[key]) form.elements.namedItem(key).value = savedUser[key]; });
	const registeredBlock = form.querySelector('[data-checkout-registered]');
	if (registeredBlock) {
		const card = registeredBlock.querySelector('[data-checkout-user-card]');
		const fields = registeredBlock.querySelector('[data-checkout-user-fields]');
		const edit = registeredBlock.querySelector('[data-checkout-edit-user]');
		const set = (selector, value) => { const node = registeredBlock.querySelector(selector); if (node) node.textContent = value || 'Не указано'; };
		set('[data-saved-user-name]', savedUser?.name || 'Покупатель');
		set('[data-saved-user-email]', savedUser?.email);
		set('[data-saved-user-phone]', savedUser?.phone);
		const showSaved = Boolean(savedUser);
		if (card) card.hidden = !showSaved;
		if (fields) fields.hidden = showSaved;
		fields?.querySelectorAll('input').forEach((input) => { input.required = !showSaved; });
		if (edit) {
			edit.hidden = !showSaved;
			edit.addEventListener('click', () => {
				const editing = fields.hidden;
				fields.hidden = !editing;
				if (card) card.hidden = editing;
				fields.querySelectorAll('input').forEach((input) => { input.required = editing; });
				edit.textContent = editing ? 'Отмена' : 'Изменить';
			});
		}
	}
	const renderItems = () => {
		const items = app.cart.getState().items;
		if (!items.length) {
			form.hidden = true;
			if (empty) empty.hidden = false;
			return;
		}
		form.hidden = false;
		if (empty) empty.hidden = true;
		let amount = 0;
		itemList?.replaceChildren();
		summary?.replaceChildren();
		items.forEach((item) => {
			const product = getProduct(item.productId);
			if (!product) return;
			const variant = product.variants.find((entry) => entry.id === item.variantId);
			const sum = product.price * item.quantity;
			amount += sum;
			const row = document.createElement('li'); row.className = 'checkout-product';
			const media = document.createElement('img'); media.className = 'checkout-product__image'; media.src = product.image; media.alt = product.imageAlt; media.loading = 'lazy';
			const info = document.createElement('div'); info.className = 'checkout-product__info';
			const title = document.createElement('a'); title.className = 'checkout-product__title'; title.href = '/product.html?id=' + encodeURIComponent(product.id); title.textContent = product.title;
			const meta = document.createElement('p'); meta.className = 'checkout-product__meta'; meta.textContent = 'Артикул: ' + product.sku + (variant ? ' · ' + variant.label : '');
			info.append(title, meta);
			const counter = document.createElement('div'); counter.className = 'checkout-product__counter';
			const minus = document.createElement('button'); minus.type = 'button'; minus.textContent = '−'; minus.setAttribute('aria-label', 'Уменьшить количество');
			const quantity = document.createElement('output'); quantity.textContent = String(item.quantity);
			const plus = document.createElement('button'); plus.type = 'button'; plus.textContent = '+'; plus.disabled = Boolean(variant && item.quantity >= variant.stock); plus.setAttribute('aria-label', 'Увеличить количество');
			minus.addEventListener('click', () => app.cart.setQuantity(item.productId, item.variantId, item.quantity - 1, variant?.stock));
			plus.addEventListener('click', () => app.cart.setQuantity(item.productId, item.variantId, item.quantity + 1, variant?.stock));
			counter.append(minus, quantity, plus);
			const price = document.createElement('strong'); price.className = 'checkout-product__total'; price.textContent = formatPrice(sum);
			const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'checkout-product__remove'; remove.textContent = '×'; remove.setAttribute('aria-label', 'Удалить товар');
			remove.addEventListener('click', () => app.cart.removeItem(item.productId, item.variantId));
			row.append(media, info, counter, price, remove); itemList?.append(row);
			const summaryRow = document.createElement('div'); summaryRow.className = 'checkout-summary__item';
			const summaryName = document.createElement('span'); summaryName.textContent = product.title + (variant ? ' · ' + variant.label : '') + ' × ' + item.quantity;
			const summaryPrice = document.createElement('strong'); summaryPrice.textContent = formatPrice(sum);
			summaryRow.append(summaryName, summaryPrice); summary?.append(summaryRow);
		});
		if (totalNode) totalNode.textContent = formatPrice(amount);
	};
	cityInput?.addEventListener('input', () => {
		const query = cityInput.value.trim().toLocaleLowerCase('ru');
		citySuggestions?.replaceChildren();
		const matches = cities.filter((city) => city.toLocaleLowerCase('ru').includes(query));
		matches.forEach((city) => {
			const option = document.createElement('button'); option.type = 'button'; option.textContent = city;
			option.addEventListener('click', () => { cityInput.value = city; citySuggestions.hidden = true; });
			citySuggestions?.append(option);
		});
		if (citySuggestions) citySuggestions.hidden = !query || matches.length === 0;
	});
	clear?.addEventListener('click', () => app.cart.clear());
	form.addEventListener('submit', async (event) => {
		event.preventDefault();
		if (!validateForm(form)) return;
		if (!app.cart.getState().items.length) return;
		const data = Object.fromEntries(new FormData(form).entries());
		const submit = form.querySelector('[type="submit"]');
		const originalLabel = submit?.textContent;
		if (submit) { submit.disabled = true; submit.textContent = 'Создаём заказ…'; }
		try {
			await app.ready;
			await app.sync();
			const result = await mockApi.createOrder(data);
			try {
				localStorage.setItem('oblako-rau-demo-user', JSON.stringify({ name: data.name, email: data.email, phone: data.phone }));
			} catch {}
			app.cart.clear();
			location.href = '/checkout-success.html?order=' + encodeURIComponent(result.order.number);
		} catch (error) {
			const message = form.querySelector('[data-form-message]');
			if (message) {
				message.textContent = error.message || 'Не удалось создать заказ. Попробуйте ещё раз.';
				message.hidden = false;
				message.classList.add('is-error');
			}
			if (submit) { submit.disabled = false; submit.textContent = originalLabel || 'Оформить заказ'; }
		}
	});
	app.cart.subscribe(renderItems);
	renderItems();
}

export function initShopPages(app) {
	renderCatalog(app);
	renderProduct(app);
	renderViewedProducts(app);
	renderFavorites(app);
	renderCart(app);
	renderCheckout(app);
	document.querySelectorAll('[data-demo-note]').forEach((node) => node.replaceChildren(notice()));
}
