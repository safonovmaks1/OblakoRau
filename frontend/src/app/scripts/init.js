import {
	createCartService,
	STORAGE_KEY as CART_STORAGE_KEY,
} from '../../services/cart/cart-service.js';
import {
	createFavoritesService,
	STORAGE_KEY as FAVORITES_STORAGE_KEY,
} from '../../services/favorites/favorites-service.js';
import { createLocalStorageAdapter } from '../../services/storage/local-storage-adapter.js';
import { getProduct, formatPrice, products, categories } from '../../data/products.js';
import { mockApi } from '../../services/api/mock-api.js';

// ИНИЦИАЛИЗАЦИЯ ПРИЛОЖЕНИЯ

export function initApp() {
	const cart = createCartService(
		createLocalStorageAdapter(CART_STORAGE_KEY)
	);

	const favorites = createFavoritesService(
		createLocalStorageAdapter(FAVORITES_STORAGE_KEY)
	);

	const cartCounters = [...document.querySelectorAll('[data-cart-count]')];
	const favoritesCounters = [...document.querySelectorAll('[data-favorites-count]')];
	const cartPreview = document.querySelector('[data-cart-preview]');

	function renderCartPreview(state) {
		if (!cartPreview) return;
		cartPreview.replaceChildren();

		const title = document.createElement('h3');
		title.className = 'cart-popover__title';
		title.textContent = state.items.length ? 'В вашей корзине' : 'Ваша корзина пуста';
		cartPreview.append(title);

		if (!state.items.length) {
			const message = document.createElement('p');
			message.className = 'cart-popover__text';
			message.textContent = 'Выберите понравившийся товар в каталоге и добавьте его в корзину.';
			const link = document.createElement('a');
			link.className = 'button cart-popover__button';
			link.href = '/catalog.html';
			link.textContent = 'Перейти в каталог';
			cartPreview.append(message, link);
			return;
		}

		const list = document.createElement('div');
		list.className = 'cart-popover__list';
		let total = 0;
		state.items.forEach((item) => {
			const product = getProduct(item.productId);
			if (!product) return;
			const variant = product.variants.find((entry) => entry.id === item.variantId);
			const lineTotal = product.price * item.quantity;
			total += lineTotal;

			const row = document.createElement('a');
			row.className = 'cart-popover__item';
			row.href = '/product.html?id=' + encodeURIComponent(product.id);

			const image = document.createElement('img');
			image.src = product.image;
			image.alt = '';
			image.loading = 'lazy';

			const info = document.createElement('span');
			info.className = 'cart-popover__item-info';
			const name = document.createElement('strong');
			name.textContent = product.title;
			const meta = document.createElement('small');
			meta.textContent = (variant ? variant.label + ' · ' : '') + item.quantity + ' шт.';
			info.append(name, meta);

			const price = document.createElement('strong');
			price.className = 'cart-popover__item-price';
			price.textContent = formatPrice(lineTotal);
			row.append(image, info, price);
			list.append(row);
		});
		const footer = document.createElement('div');
		footer.className = 'cart-popover__footer';
		const sumLabel = document.createElement('span');
		sumLabel.textContent = 'Итого';
		const sum = document.createElement('strong');
		sum.textContent = formatPrice(total);
		footer.append(sumLabel, sum);

		const link = document.createElement('a');
		link.className = 'button cart-popover__button';
		link.href = '/cart.html';
		link.textContent = 'Перейти в корзину';
		cartPreview.append(list, footer, link);
	}

	function updateCounters(state = cart.getState()) {
		const cartCount = state.items.reduce((total, item) => total + item.quantity, 0);
		const favoritesCount = favorites.getItemCount();
		cartCounters.forEach((counter) => { counter.textContent = String(cartCount); });
		favoritesCounters.forEach((counter) => { counter.textContent = String(favoritesCount); });
		renderCartPreview(state);
	}

	updateCounters();

	const productionMode = import.meta.env.VITE_API_MODE === "production";
	let hydrating = false;
	let cartQueue = Promise.resolve();
	let favoritesQueue = Promise.resolve();

	const ready = (async () => {
		try {
			const [remoteProducts, remoteCategories, remoteCart, remoteFavorites] = await Promise.all([
				mockApi.products(),
				mockApi.categories(),
				mockApi.getCart(),
				mockApi.getFavorites(),
			]);
			products.splice(0, products.length, ...remoteProducts.items);
			categories.splice(0, categories.length, ...remoteCategories.items);
			const localCart = cart.getState().items;
			hydrating = true;
			if (!productionMode && !remoteCart.items.length && localCart.length) {
				await mockApi.saveCart(localCart);
			} else {
				cart.clear();
				remoteCart.items.forEach((item) => {
					cart.addItem({ id: item.productId, variantId: item.variantId }, item.quantity);
				});
			}
			const localFavorites = favorites.getState().items;
			if (!productionMode && !remoteFavorites.items.length && localFavorites.length) {
				await mockApi.saveFavorites(localFavorites);
			} else {
				favorites.getState().items.forEach((id) => favorites.removeItem(id));
				remoteFavorites.items.forEach((id) => favorites.addItem(id));
			}
		} catch (error) {
			console.warn('Mock API недоступен. Используется локальное хранилище:', error);
		} finally {
			hydrating = false;
			cart.subscribe((state) => {
				updateCounters(state);
				if (hydrating) return;
				cartQueue = cartQueue.then(() => mockApi.saveCart(state.items)).catch((error) => console.warn('Не удалось синхронизировать корзину:', error));
			});
			favorites.subscribe((state) => {
				updateCounters();
				if (hydrating) return;
				favoritesQueue = favoritesQueue.then(() => mockApi.saveFavorites(state.items)).catch((error) => console.warn('Не удалось синхронизировать избранное:', error));
			});
			updateCounters();
		}
	})();

	return { cart, favorites, ready, sync: () => Promise.all([cartQueue, favoritesQueue]) };
}
